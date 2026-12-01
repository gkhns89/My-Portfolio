import React from "react";
import { useContent } from "../content/ContentContext";
import HeroArt from "./HeroArt";

const Hero = () => {
  const { content, t } = useContent();
  const { site, hero } = content;
  return (
    <div id="hero" className="mt-10 sm:mt-14 lg:mt-20">
      <p className="flex items-center justify-center text-xl font-medium text-brand-deep dark:text-brand-sky before:bg-brand-deep dark:before:bg-brand-sky before:h-[1px] before:flex-1 after:h-[1px] after:flex-[6] after:max-[640px]:bg-brand-deep dark:after:max-[640px]:bg-brand-sky after:max-[640px]:flex-[1] after:max-[640px]:duration-1000 after:duration-1000">
        <span className="bg-none mx-4">{site.name}</span>
      </p>
      {/* Mobilde illüstrasyon üstte (küçük), lg+ iki sütun: metin solda, illüstrasyon sağda dikey ortalı */}
      <div className="grid items-center gap-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12">
        <div className="order-2 lg:order-1">
          <h1 className="pt-4 pb-6 lg:pt-8 lg:pb-8 text-4xl sm:text-6xl lg:text-5xl xl:text-6xl font-bold leading-tight text-[#1F2937] dark:text-[#AEBCCF]">
            {t(hero.title)}
          </h1>
          <p className="max-w-xl pb-8 lg:pb-10">{t(hero.intro)}</p>
          <div className="flex justify-start max-[640px]:flex-col gap-4 ">
            <a
              className="flex justify-center items-center  max-h-[52px] max-[640px]:w-full min-w-[139px] py-[12px] px-[20px] border border-brand-deep dark:border-[#ffffff] hover:dark:border-brand-deep  rounded-md text-white dark:text-black hover:dark:text-white bg-brand-deep dark:bg-brand-ice  hover:bg-white hover:dark:bg-brand-deep hover:text-brand-deep duration-1000"
              href={`mailto:${site.email}`}
              rel="noreferrer"
            >
              {t(hero.hireButton)}
            </a>
            <a
              className="flex items-center justify-center max-h-[52px] max-[640px]:w-full min-w-[139px] py-[12px] px-[20px] border border-brand-deep dark:border-brand-ice  rounded-md hover:text-white   hover:bg-brand-deep  hover:dark:bg-brand-deep bg-white dark:bg-brand-panel text-brand-deep dark:text-brand-ice duration-1000"
              href={site.links.github}
              target="_blank"
              rel="noreferrer"
            >
              <svg
                className="w-4 h-4 mr-2 -ml-1"
                aria-hidden="true"
                focusable="false"
                data-prefix="fab"
                data-icon="github"
                role="img"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 496 512"
              >
                <path
                  fill="currentColor"
                  d="M165.9 397.4c0 2-2.3 3.6-5.2 3.6-3.3 .3-5.6-1.3-5.6-3.6 0-2 2.3-3.6 5.2-3.6 3-.3 5.6 1.3 5.6 3.6zm-31.1-4.5c-.7 2 1.3 4.3 4.3 4.9 2.6 1 5.6 0 6.2-2s-1.3-4.3-4.3-5.2c-2.6-.7-5.5 .3-6.2 2.3zm44.2-1.7c-2.9 .7-4.9 2.6-4.6 4.9 .3 2 2.9 3.3 5.9 2.6 2.9-.7 4.9-2.6 4.6-4.6-.3-1.9-3-3.2-5.9-2.9zM244.8 8C106.1 8 0 113.3 0 252c0 110.9 69.8 205.8 169.5 239.2 12.8 2.3 17.3-5.6 17.3-12.1 0-6.2-.3-40.4-.3-61.4 0 0-70 15-84.7-29.8 0 0-11.4-29.1-27.8-36.6 0 0-22.9-15.7 1.6-15.4 0 0 24.9 2 38.6 25.8 21.9 38.6 58.6 27.5 72.9 20.9 2.3-16 8.8-27.1 16-33.7-55.9-6.2-112.3-14.3-112.3-110.5 0-27.5 7.6-41.3 23.6-58.9-2.6-6.5-11.1-33.3 2.6-67.9 20.9-6.5 69 27 69 27 20-5.6 41.5-8.5 62.8-8.5s42.8 2.9 62.8 8.5c0 0 48.1-33.6 69-27 13.7 34.7 5.2 61.4 2.6 67.9 16 17.7 25.8 31.5 25.8 58.9 0 96.5-58.9 104.2-114.8 110.5 9.2 7.9 17 22.9 17 46.4 0 33.7-.3 75.4-.3 83.6 0 6.5 4.6 14.4 17.3 12.1C428.2 457.8 496 362.9 496 252 496 113.3 383.5 8 244.8 8zM97.2 352.9c-1.3 1-1 3.3 .7 5.2 1.6 1.6 3.9 2.3 5.2 1 1.3-1 1-3.3-.7-5.2-1.6-1.6-3.9-2.3-5.2-1zm-10.8-8.1c-.7 1.3 .3 2.9 2.3 3.9 1.6 1 3.6 .7 4.3-.7 .7-1.3-.3-2.9-2.3-3.9-2-.6-3.6-.3-4.3 .7zm32.4 35.6c-1.6 1.3-1 4.3 1.3 6.2 2.3 2.3 5.2 2.6 6.5 1 1.3-1.3 .7-4.3-1.3-6.2-2.2-2.3-5.2-2.6-6.5-1zm-11.4-14.7c-1.6 1-1.6 3.6 0 5.9 1.6 2.3 4.3 3.3 5.6 2.3 1.6-1.3 1.6-3.9 0-6.2-1.4-2.3-4-3.3-5.6-2z"
                ></path>
              </svg>
              GitHub
            </a>
            <a
              className="flex items-center justify-center max-h-[52px] min-w-[139px] max-[640px]:w-full py-[12px] px-[20px] border border-brand-deep dark:border-brand-ice rounded-md hover:text-white   hover:bg-brand-deep  hover:dark:bg-brand-deep bg-white dark:bg-brand-panel text-brand-deep dark:text-brand-ice duration-1000"
              href={site.links.linkedin}
              target="_blank"
              rel="noreferrer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 mr-2 -ml-1"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M4.98 3.5c0 1.381-1.11 2.5-2.48 2.5s-2.48-1.119-2.48-2.5c0-1.38 1.11-2.5 2.48-2.5s2.48 1.12 2.48 2.5zm.02 4.5h-5v16h5v-16zm7.982 0h-4.968v16h4.969v-8.399c0-4.67 6.029-5.052 6.029 0v8.399h4.988v-10.131c0-7.88-8.922-7.593-11.018-3.714v-2.155z" />
              </svg>
              LinkedIn
            </a>
          </div>
        </div>
        <div className="order-1 lg:order-2 mx-auto w-full max-w-[300px] sm:max-w-[420px] lg:max-w-[480px] lg:mr-0">
          <HeroArt />
        </div>
      </div>
    </div>
  );
};

export default Hero;
