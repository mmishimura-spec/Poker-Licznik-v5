// DEC-591 is applied to active contracts. Historical FINAL-05 remains byte-identical.
export function applySolverContracts(definitions) {
  function remove(record, key) {
    delete record.properties[key];
    record.required = record.required.filter(field => field !== key);
  }
  remove(definitions.SolverBudget, 'maxWorkUnits');
  delete definitions.BudgetWork;
  for (const variant of definitions.SolverInputV1.oneOf) remove(variant, 'workUnitVersion');
  definitions.ContractName.enum = definitions.ContractName.enum.filter(name => !['CheckpointV1', 'SolverWorkUnit'].includes(name));
}
