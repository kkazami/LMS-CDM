'use client';
import dynamic from 'next/dynamic';
import type { CohortMetrics } from '../domain/analytics';
const Charts=dynamic(()=>import('./CohortCharts'),{ssr:false,loading:()=> <p role="status">Loading charts… Tables below remain available.</p>});
const percent=(value:number)=>`${value.toFixed(1)}%`;
const topicName=(value:string)=>value.replaceAll('-',' ');
export function AnalyticsPanel({data}:{data:CohortMetrics}){
  const modules=[...new Set(data.concepts.map(row=>row.module))];
  const lastSubmission=data.activity.recentAt?new Date(data.activity.recentAt).toLocaleString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
  return <section className="ohm-surface ohm-analytics" aria-label="Student analytics"><h2>Overview</h2>
    <dl className="ohm-stats"><div><dt>Students</dt><dd>{data.roster}</dd></div><div><dt>Started</dt><dd>{data.started}</dd></div><div><dt>Finished</dt><dd>{data.completed}</dd></div><div><dt>Completion</dt><dd>{percent(data.completionPercent)}</dd></div></dl>
    <h3 className="ohm-group-title">Selected dates <span>{data.window.from} – {data.window.to}</span></h3>
    <dl className="ohm-list"><div><dt>Attempts</dt><dd>{data.activity.attempts}</dd></div><div><dt>Students submitted</dt><dd>{data.activity.students}</dd></div><div><dt>Average time</dt><dd>{data.activity.attempts?`${(data.activity.averageElapsedMs/60000).toFixed(1)} min`:'—'}</dd></div><div><dt>Last submission</dt><dd>{lastSubmission}</dd></div></dl>
    {data.roster>0&&<Charts data={data}/>}
    <h3 className="ohm-group-title">Topic scores</h3>
    {modules.map(module=><div className="ohm-topic-group" key={module}><h4>{module}</h4><ul className="ohm-list ohm-topics">{data.concepts.filter(row=>row.module===module).map(row=><li key={row.concept}><div className="ohm-topic-head"><span>{topicName(row.concept)}</span><strong>{percent(row.percent)}</strong></div><div className="ohm-meter" aria-hidden="true"><span style={{width:`${Math.min(100,Math.max(0,row.percent))}%`}} data-low={row.percent<50||undefined}/></div><p>{row.points.toFixed(1)} of {row.possible.toFixed(1)} pts · {row.assessed} of {data.roster} students</p></li>)}</ul></div>)}
    {!data.concepts.length&&<p className="ohm-muted">No topic scores yet. Scores appear after students submit work.</p>}{data.invalidEvidence>0&&<p role="status" className="ohm-muted">{data.invalidEvidence} older saved results could not be read and are not included.</p>}
    <div className="ohm-more">
    <details><summary>Topics students find difficult</summary>{data.misconceptions.length?<ul className="ohm-list">{data.misconceptions.map(row=><li key={row.concept} className="ohm-list-row"><span>{topicName(row.concept)}</span><strong>{row.count}×</strong></li>)}</ul>:<p className="ohm-muted">No unsuccessful topic results in the selected dates.</p>}</details>
    <details open={!data.roster}><summary>Module progress table</summary><div className="ohm-table-wrap"><table><caption>All-time module progress, including students who have not started</caption><thead><tr><th scope="col">Module</th><th scope="col">Levels passed / total levels</th><th scope="col">Completion</th></tr></thead><tbody>{data.modules.map(row=><tr key={row.module}><th scope="row">{row.module}</th><td>{row.passed} / {row.possible}</td><td>{percent(row.percent)}</td></tr>)}</tbody></table></div></details>
    <details><summary>Levels passed over time table</summary><div className="ohm-table-wrap"><table><caption>Total levels passed by the end of each day, including earlier passes. Each level counts once per student.</caption><thead><tr><th scope="col">Date (UTC+08:00)</th><th scope="col">Total levels passed</th></tr></thead><tbody>{data.trend.map(row=><tr key={row.date}><th scope="row">{row.date}</th><td>{row.passed}</td></tr>)}</tbody></table></div></details>
    <details><summary>About these numbers</summary><div className="ohm-about"><p>Choose a class to update these totals; search and paging only change the student list. Completion counts levels passed out of all 30 levels for each of the {data.roster} students, including students who have not started.</p><p>Attempt time runs from starting an attempt to submitting it, including breaks. Selected dates include both days; times use {data.window.timeZone}.</p><p>Topic scores use each student’s latest submission per level across all dates. A lower score on a retry can lower a topic score, but passed levels stay complete.</p></div></details>
    </div>
  </section>;
}
