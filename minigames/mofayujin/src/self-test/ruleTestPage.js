import { loadCatalog, validateCatalog } from '../config/emberCatalog.js';
import { runRuleTests, simulateRegression } from '../../tests/run-tests.js';
import { runHomeTests } from '../../tests/home-tests.js';
import { runExpeditionTests } from '../../tests/expedition-tests.js';
import { runCommerceTests } from '../../tests/commerce-tests.js';
import { runCodexTests } from '../../tests/codex-tests.js';
import { runDiscoveryIntegrationTests } from '../../tests/discovery-integration-tests.js';

const state=document.getElementById('test-state'), report=document.getElementById('test-report');
let running=false;
const readCatalog=()=>loadCatalog(url=>fetch(new URL('../'+url,window.location.href).href));
document.getElementById('run-tests').addEventListener('click',async()=>{
  if (running) return; running=true; state.textContent='运行中';
  try {
    const catalog=await readCatalog();
    const data=JSON.parse(JSON.stringify(catalog));
    const valid=validateCatalog(data);
    const negative=JSON.parse(JSON.stringify(data)); negative.towers[0].id=negative.towers[1].id;
    const rejected=validateCatalog(negative);
    const results={catalog:{ok:valid.ok&&!rejected.ok,diagnostics:valid.errors},
      run:await runRuleTests({catalog}),home:runHomeTests(),expedition:runExpeditionTests(),commerce:await runCommerceTests(),
      codex:await runCodexTests(catalog),discovery:runDiscoveryIntegrationTests(catalog)};
    report.textContent=JSON.stringify(results,null,2);
    state.textContent=Object.values(results).every(item=>item.ok)?'通过':'失败';
  } catch(error) { report.textContent=String(error.stack || error); state.textContent='失败'; }
  finally {running=false;}
});
document.getElementById('run-simulation').addEventListener('click',async()=>{
  const status=document.getElementById('simulation-state'), output=document.getElementById('simulation-report');
  if (running) return; running=true; status.textContent='运行中';
  try {
    const selected=document.getElementById('simulation-part').value;
    const part=selected==='all'?null:Number(selected);
    const count=part===null?2000:500;
    const startIndex=part===null?0:Math.max(0,Math.min(3,part))*500;
    output.textContent='';
    const result=await simulateRegression(count,{catalog:await readCatalog(),startIndex,onProgress:value=>{
      if(value.count%50===0){
        status.textContent='运行中 '+value.count+'/'+count;
        const mark=document.createElement('span');mark.id='simulation-mark-'+value.count;mark.textContent=value.count+' ';output.appendChild(mark);
      }
    }});
    const summary=document.createElement('pre');summary.id='simulation-summary';
    summary.textContent=JSON.stringify({...result,startIndex,firstSeed:result.samples[0]?.seed || null,lastSeed:result.samples[result.samples.length-1]?.seed || null,samples:result.samples.slice(0,20)},null,2);
    output.appendChild(summary);
    status.textContent=result.count===count?'完成'+count+'次':'未完成';
  } catch(error) {output.textContent=String(error.stack || error);status.textContent='失败';}
  finally {running=false;}
});

// UI-only fixture: lazy import from the existing test-page button, never game boot.
document.getElementById('open-ui-layout').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (button.disabled) return;
  button.disabled = true;
  try {
    const { startUiLayoutFixture } = await import('./uiLayoutFixture.js');
    await startUiLayoutFixture();
  } catch (error) {
    report.textContent = '界面布局检查未开启：' + String(error.stack || error);
  } finally { button.disabled = false; }
});
