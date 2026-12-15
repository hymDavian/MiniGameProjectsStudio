export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export class CloudSaveException extends Error { code:string; status:number; Reason:string; outcomeUnknown:boolean; restricted?:boolean; retryable?:boolean; restrictionReason?:string; expiresAt?:number|null; scope?:string; resumeWrites?:()=>void; }
export class CloudSaveValidationException extends CloudSaveException {}
export class CloudSaveRateLimitedException extends CloudSaveException {}
export class SaveItem { constructor(value:Json, writeLock?:string|null); Value:Json; WriteLock:string|null; }
export class DefaultReadAccessClassOptions { accessClass:string; }
export class DefaultWriteAccessClassOptions extends DefaultReadAccessClassOptions {}
export class PublicReadAccessClassOptions { constructor(playerId?:string); accessClass:string; playerId?:string; }
export class PublicWriteAccessClassOptions { accessClass:string; }
export class ProtectedReadAccessClassOptions { accessClass:string; }
export type AccessOptions = DefaultReadAccessClassOptions | PublicReadAccessClassOptions | ProtectedReadAccessClassOptions;
export class LoadOptions { constructor(accessClassOptions?:AccessOptions); AccessClassOptions:AccessOptions; }
export class SaveOptions extends LoadOptions {}
export class ListAllKeysOptions extends LoadOptions {}
export class DeleteAllOptions extends LoadOptions {}
export class DeleteOptions extends LoadOptions { constructor(accessClassOptions?:AccessOptions,writeLock?:string|null); WriteLock:string|null; }
export interface ItemMetadata { Key:string; WriteLock:string; Created:Date; Modified:Date; SizeBytes:number; }
export interface Item extends ItemMetadata { Value:{GetAs<T = Json>():T}; }
export interface PlayerData {
  ResumeWrites():void;
  LoadAllAsync(options?:LoadOptions):Promise<Map<string,Item>>;
  LoadAsync(keys?:Iterable<string>,options?:LoadOptions):Promise<Map<string,Item>>;
  SaveAsync(values:Record<string,Json|SaveItem>|Map<string,Json|SaveItem>,options?:SaveOptions):Promise<Map<string,string>>;
  DeleteAsync(key:string,options?:DeleteOptions):Promise<void>;
  DeleteAllAsync(options?:DeleteAllOptions):Promise<void>;
  ListAllKeysAsync(options?:ListAllKeysOptions):Promise<ItemMetadata[]>;
  GetUsageAsync():Promise<{limits:Record<string,number>;player:{usedBytes:number;keys:number;remainingBytes:number};project:{usedBytes:number;items:number;remainingBytes:number}}>;
}
export interface Options {
  spaceId?:string;
  getSharedIdentity?:(auth:{appKey:string;cpId:string}|null)=>Promise<{uid:string;sid?:string;displayName?:string;mocked?:boolean}>;
  onRestriction?:(error:CloudSaveException)=>void;
  configUrl?:string; timeoutMs?:number; testPlayerName?:string;
  getIdentity?:()=>Promise<{userId:string;gameId:string;packageName?:string;displayName?:string;mocked?:boolean}>;
  fetchImpl?:typeof fetch; cryptoProvider?:Crypto; storage?:Pick<Storage,'getItem'|'setItem'>;
}
export interface CollectionFile {archiveUUID:string;fileId:string;part?:'data'|'cover'}
export interface CollectionRecord {
  id:string;key:string;ownerId:string|null;data:Record<string,Json>;partial:boolean;
  files:CollectionFile[];writeLock:string;sizeBytes:number;createdAt:number;updatedAt:number;
}
export interface CollectionQuery {
  index?:string;equals?:Json[];range?:{gt?:Json;gte?:Json;lt?:Json;lte?:Json};ownerId?:string;
  descending?:boolean;cursor?:string;limit?:number;select?:string[];excludeIds?:string[];excludeSelf?:boolean;
}
export interface CollectionPage {results:CollectionRecord[];nextCursor:string|null;hasMore:boolean;sampling?:'bounded';candidateLimit?:number}
export type CollectionMutation = {op:'create'|'update'|'delete';id?:string;key?:string;data?:Record<string,Json>;files?:CollectionFile[];writeLock?:string};
export interface CollectionClient {
  GetConfigAsync():Promise<{name:string;policy:Record<string,Json>;writeLock:string}>;
  GetAsync(id:string):Promise<CollectionRecord>;
  GetManyAsync(ids:Iterable<string>):Promise<{results:CollectionRecord[]}>;
  QueryAsync(query?:CollectionQuery):Promise<CollectionPage>;
  SampleAsync(query?:CollectionQuery):Promise<CollectionPage>;
  BatchWriteAsync(operations:CollectionMutation[]):Promise<{results:(CollectionRecord|{id:string;deleted:true})[]}>;
  CreateAsync(options:{key:string;data:Record<string,Json>;files?:CollectionFile[]}):Promise<CollectionRecord>;
  UpdateAsync(id:string,data:Record<string,Json>,writeLock:string,options?:{files?:CollectionFile[]}):Promise<CollectionRecord>;
  DeleteAsync(id:string,writeLock:string):Promise<void>;
  GetFileAsync(id:string,index?:number):Promise<Blob>;
}
export interface CloudSaveClient {Data:{Player:PlayerData;Collections:{GetCollection(name:string):CollectionClient}};ForSpace(spaceId:string):CloudSaveClient}
export function createCloudSaveService(options?:Options):CloudSaveClient;
