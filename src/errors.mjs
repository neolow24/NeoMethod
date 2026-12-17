/** Machine-readable errors with a stable code, entity/path and human explanation. */
export class NeoMethodError extends Error {
  constructor(code, path, reason) {
    super(`${code} at ${path}: ${reason}`);
    this.name = new.target.name;
    this.code = code;
    this.path = path;
    this.reason = reason;
  }
  toJSON() { return {name:this.name, code:this.code, path:this.path, reason:this.reason}; }
}
export class DataValidationError extends NeoMethodError {
  constructor(path, reason) { super('INVALID_DATASET',path,reason); }
}
export class ScopeError extends NeoMethodError {
  constructor(code,path,reason) { super(code,path,reason); }
}
export const fail = (path,reason) => { throw new DataValidationError(path,reason); };
export const requireData = (condition,path,reason) => { if (!condition) fail(path,reason); };
