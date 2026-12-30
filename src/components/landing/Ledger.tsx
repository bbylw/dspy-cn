import { STATS } from "../../data/site";

export function Ledger() {
  return (
    <section className="ledger" aria-label="DSPy 社区数据">
      <div className="container">
        <div className="ledger__inner" data-reveal>
          {STATS.map((item) => (
            <div key={item.label} className="ledger__item">
              <span className="ledger__value italic-la">{item.value}</span>
              <span className="ledger__label">{item.label}</span>
              <span className="ledger__note">{item.note}</span>
            </div>
          ))}
        </div>
        <p className="ledger__source">
          数据截至 2026.12 · 来源：GitHub API、PyPI 下载统计与项目 README
        </p>
      </div>
    </section>
  );
}
