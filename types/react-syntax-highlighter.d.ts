// src/types/react-syntax-highlighter.d.ts

declare module "react-syntax-highlighter" {
  export const Prism: React.ComponentType<any>;
  export const Light: React.ComponentType<any>;
  export const LightAsync: React.ComponentType<any>;
  export const PrismAsync: React.ComponentType<any>;
  // You can add other exports if you need them later.
}

declare module "react-syntax-highlighter/dist/esm/styles/prism" {
  export const oneDark: any;
  // Add other themes as needed
}
