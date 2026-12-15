/** Unity-shaped Player Data entry. Identity/config are owned by the platform. */
import { createCloudSaveService } from './CloudSave.mjs';
export * from './CloudSave.mjs';
type Options = Parameters<typeof createCloudSaveService>[0];
export declare function getCloudSaveService(options?: Options): import("./CloudSave.mjs").CloudSaveClient;
export declare const CloudSaveService: Readonly<{
    readonly Instance: import("./CloudSave.mjs").CloudSaveClient;
}>;
