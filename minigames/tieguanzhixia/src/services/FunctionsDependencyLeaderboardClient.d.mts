export { LeaderboardError } from './FunctionsDependencyManagedLeaderboard.mjs';
export function applyPlayerRestriction<T extends Error>(error:T,details:unknown,code:string):T;
export function showPlayerRestriction(error:Error & {restricted?:boolean;resumeWrites?:()=>void},onRestriction?:(error:any)=>void):void;
export function signLeaderboardRequest(input:{method:string;path:string;projectId:string;boardType:string;userId:string;iapUuid:string;gameId:string;body:string},appKey:string,cryptoProvider:Crypto):Promise<Record<string,string>>;
