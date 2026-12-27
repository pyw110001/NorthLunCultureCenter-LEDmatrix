import ReactDOM from "react-dom/client";
import { createElement } from "react";

const photo = new URLSearchParams(location.search).has("photo");
const root = ReactDOM.createRoot(document.getElementById("root")!);
async function launch() {
  const [module, css] = photo
    ? await Promise.all([import("./App"), import("./styles.css?inline")])
    : await Promise.all([import("./ui/Simulator"), import("./ui/matrix.css?inline")]);
  const style = document.createElement("style");
  style.textContent = css.default;
  document.head.append(style);
  if (photo) document.title = "北仑文化中心 · 二维照片工作台";
  root.render(createElement(module.default));
}
void launch();
