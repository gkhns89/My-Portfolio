import React from "react";
import { useContent } from "../content/ContentContext";

const Skills = () => {
  const { content, t } = useContent();
  const { skills } = content;

  return (
    <div id="skills" className="mt-10 lg:mt-14 scroll-mt-6">
      <h1 className="text-4xl sm:text-5xl text-[#1f2937] dark:text-[#AEBCCF] font-semibold">
        {t(skills.title)}
      </h1>
      <div className="mt-8 grid gap-10 md:grid-cols-3 md:gap-8 lg:gap-12">
        {skills.items.map((skill) => {
          return (
            <div key={skill.id}>
              <h2 className="text-2xl lg:text-3xl text-brand dark:text-brand-sky font-medium">
                {t(skill.title)}
              </h2>
              <p className="mt-3 lg:mt-4">{t(skill.description)}</p>
            </div>
          );
        })}
      </div>

      <hr className="my-12 mx-0 border-t border-brand-slate/40" />
    </div>
  );
};

export default Skills;
