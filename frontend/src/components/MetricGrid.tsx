import type { MetricCard } from "../lib/types";

type Props = {
  metrics: MetricCard[];
};

export function MetricGrid({ metrics }: Props) {
  return (
    <section className="metric-grid">
      {metrics.map((metric) => (
        <article className="metric" key={metric.label}>
          <span>{metric.label}</span>
          <strong>{metric.value}</strong>
          <small>{metric.change}</small>
        </article>
      ))}
    </section>
  );
}

