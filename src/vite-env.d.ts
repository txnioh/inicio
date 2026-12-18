/// <reference types="vite/client" />

declare const __BUILD_INFO__: {
  hash: string;
  message: string;
  date: string;
};

declare module '*?wave2';
declare module '*?wave3';
declare module '*?wave4';

interface Document {
  readonly activeViewTransition?: ViewTransition | null;
}
