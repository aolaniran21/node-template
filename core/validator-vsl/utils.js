// const { processQualifiers, processPossibleValues } = require('./utils');
function processQualifiers(qualifiers) {
  let processedQualifiers;
  if (qualifiers) {
    processedQualifiers = {};
    const qualifierTokens = qualifiers.split('|');
    qualifierTokens.forEach((qt) => {
      const [qtKey, qtValue] = qt.split(':');
      processedQualifiers[qtKey] = {
        value: qtValue,
      };
    });
  }
  return processedQualifiers;
}

function processPossibleValues(values = '') {
  let processedValues;
  if (values) {
    processedValues = values.split('|');
  }
  return processedValues;
}

module.exports = {
  processQualifiers,
  processPossibleValues,
};
