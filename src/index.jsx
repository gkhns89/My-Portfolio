import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import LanguagePreferenceProvider from "./Contexts/LnContext";
import { ContentProvider } from "./content/ContentContext";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <LanguagePreferenceProvider>
    <ContentProvider>
      <App />
    </ContentProvider>
  </LanguagePreferenceProvider>
);
