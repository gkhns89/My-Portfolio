import React from "react";
import { useContent } from "../content/ContentContext";

const Footer = () => {
  const { content, t, ui } = useContent();
  const { site, footer } = content;

  return (
    <div className="bg-brand-paper dark:bg-brand-abyss w-full px-[8%]">
      <div className="max-w-[1440px] my-0 mx-auto">
        <div>
          <h2 className="max-w-[540px] dark:text-[#AEBCCF] text-[#1F2937] text-2xl sm:text-3xl lg:text-5xl leading-tight font-semibold pt-32 pb-20 max-[640px]:pt-20 max-[640px]:pb-12">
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
  );
};

export default Footer;