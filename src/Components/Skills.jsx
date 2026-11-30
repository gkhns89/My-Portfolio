import React from "react";
import { useContent } from "../content/ContentContext";

const Skills = () => {
  const { content, t } = useContent();
  const { skills } = content;

  return (
    <div id="skills" className="mt-28">
      <h1 className="text-5xl text-[#1f2937] dark:text-[#AEBCCF] font-semibold">
        {t(skills.title)}
      </h1>
      <div className="mt-3 flex flex-row max-[640px]:flex-col  justify-between gap-4">
        {skills.items.map((skill) => {
          return (
            <div
              key={skill.id}
              className="max-w-xs max-[640px]:max-w-md mt-[0.688rem]"
            >
              <h2 className="text-3xl text-brand dark:text-brand-sky font-medium">
                {t(skill.title)}
              </h2>
              <p className="mt-7">{t(skill.description)}</p>
            </div>
          );
        })}
      </div>

      <hr className="my-8 mx-0 border-t border-brand-slate/40" />
    </div>
  );
};

export default Skills;
