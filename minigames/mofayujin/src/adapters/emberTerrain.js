/** Stable terrain is authored as ordinary sprite instances in Scene Document.
 * The two generated material tiles are assembled offline, not a parallel tilemap.
 * Every rendered board/road is the exact resource/transform visible in the editor.
 */
export function drawBattleTerrain(assets, ctx, sceneData, run = {}) {
  if (!sceneData) return false;
  const nodes = sceneData.document.nodes;
  const hasGround = nodes.some(node => node.visible && node.gameplay?.tags?.includes('battle-ground'));
  if (!hasGround) return false;
  assets.drawScene(ctx, { width: 1920, height: 1080 }, sceneData, { roles: ['ground','road','obstacle','decoration'] });
  return true;
}
export function groundShadow(ctx, x, y, radius, alpha = .32) {
  ctx.save(); ctx.fillStyle = 'rgba(7,9,17,' + alpha + ')';
  ctx.beginPath(); ctx.ellipse(x, y + 2, radius, radius * .30, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
export function worldSpriteId(assets, id) {
  return assets.byId && assets.byId['world_' + id] ? 'world_' + id : id;
}
/** Draw the retained artwork using its visible crop and one ground-contact anchor. */
export function drawGroundedSprite(assets, ctx, id, x, y, height) {
  const target = worldSpriteId(assets, id), image = assets.image(target);
  if (!image) return false;
  const width = height * (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
  groundShadow(ctx, x, y, Math.min(width * .34, 72));
  ctx.drawImage(image, x - width * .5, y - height * .90, width, height);
  return true;
}
