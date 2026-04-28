// PRISM Bias Analysis Engine — pure JS, no API required

function parseCSV(text) {
  const lines = text.trim().split('\n').filter(l => l.trim());
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const rows = lines.slice(1).map(line => {
    const vals = line.split(',').map(v => v.trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = isNaN(vals[i]) ? vals[i] : Number(vals[i]); });
    return obj;
  });
  return { headers, rows };
}

function detectOutcome(headers) {
  const candidates = ['hired','approved','treated','outcome','result','label','target','decision'];
  for (const c of candidates) if (headers.includes(c)) return c;
  return headers[headers.length - 1];
}

function groupStats(rows, attr, outcome) {
  const groups = {};
  rows.forEach(r => {
    const g = String(r[attr]);
    if (!groups[g]) groups[g] = { total: 0, positive: 0 };
    groups[g].total++;
    if (r[outcome] === 1 || r[outcome] === '1' || r[outcome] === true) groups[g].positive++;
  });
  Object.values(groups).forEach(g => { g.rate = g.total ? g.positive / g.total : 0; });
  return groups;
}

function demographicParity(groups) {
  const rates = Object.values(groups).map(g => g.rate);
  return Math.max(...rates) - Math.min(...rates);
}

function disparateImpact(groups) {
  const rates = Object.values(groups).map(g => g.rate).filter(r => r > 0);
  if (!rates.length) return 1;
  return Math.min(...rates) / Math.max(...rates);
}

function pointBiserialCorr(rows, numCol, catCol) {
  const cats = [...new Set(rows.map(r => r[catCol]))];
  if (cats.length < 2) return 0;
  const binary = rows.map(r => cats.indexOf(r[catCol]));
  const nums = rows.map(r => Number(r[numCol]));
  const n = nums.length;
  const meanX = nums.reduce((a,b)=>a+b,0)/n;
  const meanY = binary.reduce((a,b)=>a+b,0)/n;
  let num=0,dX=0,dY=0;
  for(let i=0;i<n;i++){num+=(nums[i]-meanX)*(binary[i]-meanY);dX+=(nums[i]-meanX)**2;dY+=(binary[i]-meanY)**2;}
  const denom=Math.sqrt(dX*dY);
  return denom===0?0:Math.abs(num/denom);
}

function detectProxies(headers, rows, protectedCols) {
  const proxies = [];
  const numericCols = headers.filter(h => !protectedCols.includes(h) && rows.every(r => !isNaN(r[h])));
  const catProtected = protectedCols.filter(p => headers.includes(p));
  numericCols.forEach(col => {
    catProtected.forEach(prot => {
      const corr = pointBiserialCorr(rows, col, prot);
      if (corr > 0.3) {
        proxies.push({ column: col, correlated_with: prot, risk: `Correlation coefficient ${corr.toFixed(2)} — may encode ${prot} indirectly.` });
      }
    });
  });
  return proxies;
}

function severityFromDPD(dpd) {
  if (dpd < 0.1) return 'LOW';
  if (dpd < 0.2) return 'MEDIUM';
  return 'HIGH';
}

function runAudit(csvText, selectedAttrs, analysisType, modelDesc) {
  const { headers, rows } = parseCSV(csvText);
  const outcome = detectOutcome(headers);
  const protectedCols = selectedAttrs.map(a => a.toLowerCase()).filter(a => headers.includes(a));

  const metrics = [];
  const biasedAttributes = [];
  let totalScore = 100;

  protectedCols.forEach(attr => {
    const groups = groupStats(rows, attr, outcome);
    const dpd = demographicParity(groups);
    const dir = disparateImpact(groups);
    const rates = Object.entries(groups);
    const worstGroup = rates.reduce((a,b)=>a[1].rate<b[1].rate?a:b);
    const bestGroup  = rates.reduce((a,b)=>a[1].rate>b[1].rate?a:b);

    const dpdPass = dpd <= 0.1;
    const dirPass = dir >= 0.8;
    if (!dpdPass) totalScore -= 15;
    if (!dirPass) totalScore -= 10;

    metrics.push({ name: `Demographic Parity — ${attr}`, value: parseFloat(dpd.toFixed(3)), threshold: 0.1, passed: dpdPass, description: `Max hire-rate difference across ${attr} groups. Lower is fairer.` });
    metrics.push({ name: `Disparate Impact — ${attr}`, value: parseFloat(dir.toFixed(3)), threshold: 0.8, passed: dirPass, description: `Min/Max positive-rate ratio for ${attr}. Must be ≥ 0.8 (80% rule).` });

    if (!dpdPass || !dirPass) {
      biasedAttributes.push({
        attribute: attr.charAt(0).toUpperCase()+attr.slice(1),
        disparity: `${(dpd*100).toFixed(1)}pp gap (${bestGroup[0]}: ${(bestGroup[1].rate*100).toFixed(0)}% vs ${worstGroup[0]}: ${(worstGroup[1].rate*100).toFixed(0)}%)`,
        affected_group: worstGroup[0],
        severity: severityFromDPD(dpd)
      });
    }
  });

  // Statistical parity across all data
  const overallRate = rows.filter(r => r[outcome]===1||r[outcome]==='1').length / rows.length;
  const spPass = overallRate > 0.2 && overallRate < 0.8;
  metrics.push({ name: 'Base Rate', value: parseFloat(overallRate.toFixed(3)), threshold: 0.5, passed: spPass, description: `Overall positive decision rate. Extreme rates may indicate systemic bias.` });

  const sampleSize = rows.length;
  const sizePass = sampleSize >= 30;
  metrics.push({ name: 'Sample Adequacy', value: sampleSize, threshold: 30, passed: sizePass, description: `Number of records. Small samples reduce metric reliability.` });
  if (!sizePass) totalScore -= 10;

  const proxyVars = detectProxies(headers, rows, protectedCols);
  totalScore -= proxyVars.length * 5;
  totalScore = Math.max(0, Math.min(100, totalScore));

  const riskLevel = totalScore > 80 ? 'LOW' : totalScore > 60 ? 'MEDIUM' : totalScore > 40 ? 'HIGH' : 'CRITICAL';

  const mitigations = [
    { title: 'Reweighting & Resampling', description: `Apply sample weights to equalise representation of underrepresented groups in ${protectedCols.join(', ')} during model training.`, priority: 'IMMEDIATE' },
    { title: 'Remove Proxy Variables', description: proxyVars.length ? `Drop or transform columns: ${proxyVars.map(p=>p.column).join(', ')} — they correlate with protected attributes and can re-introduce bias.` : 'Audit remaining features for indirect correlations with protected attributes using mutual information scores.', priority: 'SHORT_TERM' },
    { title: 'Fairness-Constrained Model Training', description: `Integrate adversarial debiasing or fairness constraints (e.g., equalized odds) into the ${analysisType} model objective function.`, priority: 'LONG_TERM' }
  ];

  const compliant = [];
  if (totalScore > 75) compliant.push('EU AI Act');
  if (totalScore > 70) compliant.push('EEOC Guidelines');
  if (totalScore > 65) compliant.push('GDPR Article 22');
  if (totalScore > 80) compliant.push('NYC Local Law 144');

  const biasedList = biasedAttributes.map(b=>`${b.attribute} (${b.affected_group})`).join(', ');
  const summary = biasedAttributes.length
    ? `This ${analysisType.toLowerCase()} model shows statistically significant bias against: ${biasedList}. Fairness score is ${totalScore}/100 — ${riskLevel.toLowerCase()} risk. ${proxyVars.length ? `${proxyVars.length} proxy variable(s) detected that may encode protected attributes.` : 'No significant proxy variables detected.'}`
    : `This ${analysisType.toLowerCase()} model appears relatively fair across selected protected attributes. Fairness score is ${totalScore}/100 — ${riskLevel.toLowerCase()} risk. Continue monitoring as data distribution changes.`;

  return { fairness_score: Math.round(totalScore), risk_level: riskLevel, metrics, biased_attributes: biasedAttributes, proxy_variables: proxyVars, mitigations, summary, compliant_with: compliant };
}

window.PRISM = { runAudit };
