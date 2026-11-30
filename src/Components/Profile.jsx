import React from "react";
import { useContent } from "../content/ContentContext";

const Profile = () => {
  const { content, t } = useContent();
  const { profile } = content;
  return (
    <div>
      <h1 className="text-5xl font-semibold text-[#1f2937] dark:text-[#AEBCCF]">
        {t(profile.title)}
      </h1>
      <div className="mt-8 flex flex-row max-lg:flex-col justify-between gap-8">
        <div>
          <h2 className="text-3xl text-brand dark:text-brand-sky font-medium">
            {t(profile.detailsTitle)}
          </h2>
          <table className="mt-[1.313rem] text-black dark:text-white">
            <tbody>
              {profile.facts.map((fact) => (
                <tr key={fact.id} className="text-left leading-8">
                  <td className="font-semibold pr-5 min-w-[145px] align-top">
                    {t(fact.label)}
                  </td>
                  <td>{t(fact.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-3xl text-brand dark:text-brand-sky font-medium">
            {t(profile.aboutTitle)}
          </h2>
          <div className="max-w-[560px]">
            <p className="mt-[1.313rem]">{t(profile.about)}</p>
          </div>
        </div>
      </div>
      <hr className="my-8 mx-0 border-t border-brand-slate/40" />
    </div>
  );
};

export default Profile;
