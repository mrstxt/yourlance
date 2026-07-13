import type { Project } from "../lib/types";

const columns = [
  { key: "backlog", label: "Yangi" },
  { key: "in_progress", label: "Jarayonda" },
  { key: "review", label: "Tekshiruv" },
  { key: "paid", label: "To'landi" }
];

type Props = {
  projects: Project[];
};

export function ProjectBoard({ projects }: Props) {
  return (
    <section className="panel board-panel">
      <div className="panel-header">
        <div>
          <h2>Ishlar doskasi</h2>
          <p>Buyurtmalar holati va deadline nazorati</p>
        </div>
      </div>
      <div className="board">
        {columns.map((column) => (
          <div className="board-column" key={column.key}>
            <h3>{column.label}</h3>
            {projects
              .filter((project) => project.status === column.key)
              .map((project) => (
                <article className="project-card" key={project.id}>
                  <strong>{project.title}</strong>
                  <span>{project.client_name}</span>
                  <div>
                    <small>${project.paid_amount} / ${project.agreed_price}</small>
                    <small>{Math.round(project.tracked_minutes / 60)} soat</small>
                  </div>
                </article>
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}

