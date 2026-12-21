export class LeaderboardError extends Error {
  code: number; status: number; reason: string | number;
  submissionId?: string; outcomeUnknown?: boolean;
  restricted?:boolean;retryable?:boolean;restrictionReason?:string;expiresAt?:number|null;scope?:string;
}
export interface Image { url: string; color?: string; gifUrl?: string; height?: number; width?: number; mediumUrl?: string; originalFormat?: string; originalSize?: number; originalUrl?: string; smallUrl?: string }
export interface Score { rank: number | null; rankDisplay: string; score: number; scoreDisplay: string; user: {openid:string; name:string; avatar:Image; unionid?:string}; data:Record<string,unknown>; createdAt:number; updatedAt:number }
export interface Period {periodToken:string;display:string}
export interface Leaderboard {id:string;name:string;background:Image;period:Period;availablePeriods:Period[];score:Score|null;group:string;default:boolean}
export interface Callback<T> {onSuccess?(result:T):void;onFailure?(code:number,message:string):void}
export interface Query {leaderboardId:string;collection?:'public'|'friends';periodToken?:string}
export interface Page {leaderboard:Leaderboard;scores:Score[];isTruncated:boolean;nextContinuationToken:string}
export interface OwnScore {leaderboard:Leaderboard;currentUserScore:Score|null}
export interface List<T> {items:T[];isTruncated:boolean;nextContinuationToken:string}
export interface SubmitResult {results:{leaderboardId:string;openid:string;periodToken:string;scoreResult:{rawScore:number;newBest:boolean;scoreDisplay:string}}[];submissionId:string}
export interface OpenOptions extends Query {showEntryTime?:boolean;callback?:Callback<{close():void}>}
export interface LeaderboardManager {
  openLeaderboard(options:OpenOptions):Promise<{close():void}>;
  submitScores(options:{scores:{leaderboardId:string;score:number;data?:Record<string,unknown>}[];submissionId?:string;callback?:Callback<SubmitResult>}):Promise<SubmitResult>;
  loadLeaderboardScores(options:Query & {maxSize?:number;continuationToken?:string;callback?:Callback<Page>}):Promise<Page>;
  loadCurrentPlayerLeaderboardScore(options:Query & {callback?:Callback<OwnScore>}):Promise<OwnScore>;
  loadPlayerCenteredScores(options:Query & {maxCount?:number;callback?:Callback<Page>}):Promise<Page>;
  loadLeaderboardPeriods(options:Query & {maxSize?:number;continuationToken?:string;callback?:Callback<List<Period>>}):Promise<List<Period>>;
  loadLeaderboards(options?:{maxSize?:number;continuationToken?:string;callback?:Callback<List<{id:string;name:string;group:string;default:boolean}>>}):Promise<List<{id:string;name:string;group:string;default:boolean}>>;
}
export interface Options {
  onRestriction?:(error:Error & {restricted?:boolean;retryable?:boolean;restrictionReason?:string;expiresAt?:number|null;scope?:string;resumeWrites?:()=>void})=>void;
  getIdentity():Promise<{userId:string;gameId?:string;packageName?:string;displayName?:string;avatar?:string;mocked?:boolean}>;
  configUrl?:string;timeoutMs?:number;testPlayerName?:string;fetchImpl?:typeof fetch;cryptoProvider?:Crypto;storage?:Pick<Storage,'getItem'|'setItem'>;
}
export function createLeaderboardManager(options:Options):LeaderboardManager;
/** Shared implementation transport; games normally use the typed SDK entry. */
export function createRuntimeTransport(options:Options & {errorFromResponse?:(data:unknown,status:number)=>Error|undefined}):Promise<{
  config:Record<string,unknown>; random():string;
  player():Promise<Record<string,string>>;
  requestAI(resource:string,identity:Record<string,string>,init:RequestInit,binary?:boolean):Promise<any>;
  aiStreamConnection(runId:string,identity:Record<string,string>):Promise<{url:string;token:string}>;
  requestResource(resource:string,identity:Record<string,string>,init:RequestInit,binary?:boolean):Promise<any>;
  requestFile(resource:string,identity:Record<string,string>,init:RequestInit,binary?:boolean):Promise<any>;
  request(path:string,identity:Record<string,string>,init:RequestInit):Promise<any>;
}>;
