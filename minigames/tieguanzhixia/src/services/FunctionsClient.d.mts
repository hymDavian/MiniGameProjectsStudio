export interface FunctionCallOptions {requestId?:string;releaseId?:string;identity?:'runtime'|'asset'}
export interface FunctionResult<T=unknown> {result:T;requestId:string;executionId:string}
export class FunctionError extends Error {code:string;requestId:string;executionId:string;outcomeUnknown:boolean;constructor(code:string,requestId:string,executionId?:string)}
export interface FunctionOperation<T=unknown> {executionId:string;requestId:string;state:'running'|'succeeded'|'failed'|'uncertain';result?:T;code?:string}
export function createFunctionsService(options?:Record<string,unknown>): {CallAsync<T=unknown>(name:string,input?:unknown,params?:FunctionCallOptions):Promise<FunctionResult<T>>;GetOperationAsync<T=unknown>(requestId:string,params?:FunctionCallOptions):Promise<FunctionOperation<T>>;GetFileUrlAsync(ticket:string):Promise<string>;Disconnect():void};
