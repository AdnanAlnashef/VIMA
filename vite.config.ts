import {defineConfig} from "vite";

// Keep the stable React runtime separate from the growing application.
// The offline inventory and APK include both local chunks.
export default defineConfig({
  build:{rolldownOptions:{output:{codeSplitting:{
    groups:[{name:"react-runtime",test:/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/}]
  }}}}
});
