import React from "react";
import { useContent } from "../content/ContentContext";

const Projects = () => {
  const { content, t, ui } = useContent();
  const { projects } = content;

  return (
    <div id="projects">
      <h1 className="text-5xl font-semibold text-[#1f2937] dark:text-[#AEBCCF]">
        {t(projects.title)}
      </h1>
      {/* Project Container */}
      <div className="pContainer">
        {projects.items.map((project) => {
          return (
            //Project Cards

            <div key={project.id} className="pItem">
              <div className="  ">
                <div className=" hover:rotate-0 rotate-3 transition duration-500">
                  <img
                    className="max-h-fit"
                    src={project.image}
                    alt={t(project.title)}
                    loading="lazy"
                  />
                </div>
              </div>
              <h3 className="text-3xl/7 font-medium text-brand dark:text-brand-sky py-[18px]">
                {t(project.title)}
              </h3>
              <p className="text-sm/[17.5px]">{t(project.description)}</p>
              <div className="flex flex-wrap justify-items-start gap-[8px] py-[18px]">
                {project.tags.map((item, index) => (
                  <button
                    key={index}
                    className="border border-brand-deep dark:border-brand-sky text-brand-deep  dark:text-brand-ice text-sm/[14px] font-medium rounded-[4px] px-[18px] pt-[6px] pb-[7px] max-h-[27px] w-auto"
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="flex flex-row pb-8 justify-between">
                <a
                  className="text-base/[16px] font-medium text-brand-deep dark:text-brand-ice  underline underline-offset-2 "
                  href={project.githubUrl}
                  target="_newtab"
                >
                  {ui.projectLinks.github}
                </a>
                <a
                  className="text-base/[16px] font-medium text-brand-deep dark:text-brand-ice underline underline-offset-2 "
                  href={project.siteUrl}
                  target="_newtab"
                >
                  {ui.projectLinks.site}
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Projects;
