import React from "react";
import { useContent } from "../content/ContentContext";
import Wave from "./Wave";

const Footer = () => {
  const { content, t, ui } = useContent();
  const { site, footer } = content;

  return (
    <>
      {/* Sayfa zemininden alt bilgiye dalgayla geçiş */}
      <div className="bg-white dark:bg-brand-night duration-1000">
        <Wave flip className="text-brand-paper dark:text-brand-abyss" />
      </div>
      <div className="bg-brand-paper dark:bg-brand-abyss w-full">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div>
            <h2 className="max-w-[540px] dark:text-[#AEBCCF] text-[#1F2937] text-2xl sm:text-3xl lg:text-5xl leading-tight font-semibold pt-12 pb-16 lg:pt-16 lg:pb-20">
              {t(footer.title)}
            </h2>
          </div>

          <div className="flex justify-between gap-6 pb-28 max-[640px]:flex-col max-[640px]:pb-16">
            <div>
              <span>👉</span>
              <a
                className="text-brand-deep dark:text-brand-sky text-lg sm:text-xl leading-6 font-normal underline"
                href={`mailto:${site.email}`}
                title={ui.footer.mailTitle}
              >
                {site.email}
              </a>
            </div>
            <div className="flex gap-5 text-[18px] leading-[150%] font-medium max-[640px]:flex-col max-[640px]:gap-2">
              <a href={site.links.blog}>
                <span className="text-[#1F2937] dark:text-brand-ice">
                  {ui.footer.blog}
                </span>
              </a>
              <a
                className="text-brand-charcoal dark:text-[#c9d6db]"
                href={site.links.github}
                target="_blank"
                rel="noreferrer"
              >
                Github
              </a>
              <a
                className="text-brand-deep dark:text-brand-sky"
                href={site.links.linkedin}
                target="_blank"
                rel="noreferrer"
              >
                Linkedin
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Footer;