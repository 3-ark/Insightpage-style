declare module 'markdown-tables-to-json' {
  export const Extractor: {
    extractObject(
      table: string,
      layout: 'columns' | 'rows',
      transpose: boolean
    ): Record<string, Record<string, string>>;
  };
}
