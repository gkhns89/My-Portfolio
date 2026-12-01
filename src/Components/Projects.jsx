import React from "react";
import { useContent } from "../content/ContentContext";

const linkClass =
  "text-base/[16px] font-medium text-brand-deep dark:text-brand-ice underline underline-offset-2";

const Projects = () => {
  const { content, t, ui } = useContent();
  const { projects } = content;

  return (
    <div id="projects" className="scroll-mt-6">
      <h1 className="text-4xl sm:text-5xl font-semibold text-[#1f2937] dark:text-[#AEBCCF]">
        {t(projects.title)}
      </h1>
      <div className="pContainer">
        {projects.items.map((project) => (
          <article key={project.id} className="pItem">
            <div className="rotate-3 transition duration-500 hover:rotate-0">
              {/* Farklı oranlı görseller kartta aynı oranda, üstten kırpılarak gösterilir */}
              <img
                className="aspect-[16/10] w-full object-cover object-top"
                src={project.image}
                alt={t(project.title)}
                loading="lazy"
              />
            </div>
            <h3 className="text-3xl/7 font-medium text-brand dark:text-brand-sky py-[18px]">
              {t(project.title)}
            </h3>
            <p className="text-sm/[17.5px]">{t(project.description)}</p>
            <ul className="flex flex-wrap gap-[8px] py-[18px]">
              {project.tags.map((tag) => (
                <li
                  key={tag}
                  className="border border-brand-deep dark:border-brand-sky text-brand-deep dark:text-brand-ice text-sm/[14px] font-medium rounded-[4px] px-[18px] pt-[6px] pb-[7px]"
                >
                  {tag}
                </li>
              ))}
            </ul>
            {/* GitHub'ı private olan ya da sitesi olmayan projelerde ilgili link gösterilmez */}
            <div className="mt-auto flex flex-row pb-8 justify-between gap-4">
              {project.githubUrl && (
                <a className={linkClass} href={project.githubUrl} target="_blank" rel="noopener noreferrer">
                  {ui.projectLinks.github}
                </a>
              )}
              {project.siteUrl && (
                <a className={`${linkClass} ml-auto`} href={project.siteUrl} target="_blank" rel="noopener noreferrer">
                  {ui.projectLinks.site}
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export default Projects;
