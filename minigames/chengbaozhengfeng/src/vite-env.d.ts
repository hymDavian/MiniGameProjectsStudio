/// <reference types="vite/client" />

declare const __PM_BUILD_ID__: string

declare module '*.css'
declare module '*.json' {
  const value: any
  export default value
}
