export function validateEvidence(evidence, fingerprint, validate, bindSource = true) {
  if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)) return ['invalid-evidence-shape']
  const reasons = []
  if (bindSource && evidence.sourceFingerprint !== fingerprint) reasons.push('evidence-source-mismatch')
  try {
    const validation = validate(evidence)
    if (!Array.isArray(validation) || validation.some((reason) => typeof reason !== 'string')) reasons.push('invalid-validation-result')
    else reasons.push(...validation)
  } catch {
    reasons.push('invalid-evidence-content')
  }
  return reasons
}
