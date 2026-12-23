export type Commit = { id: number; message: string; files: Record<string, string> };

/** 純記憶體的工作區，模擬檔案與 git checkpoint。不會執行真的 git，也不會寫入磁碟。 */
export class Workspace {
  private files = new Map<string, string>();
  private commits: Commit[] = [];

  exists(path: string): boolean {
    return this.files.has(path);
  }
  read(path: string): string {
    const text = this.files.get(path);
    if (text === undefined) throw new Error(`沒有檔案 ${path}`);
    return text;
  }
  write(path: string, text: string): void {
    this.files.set(path, text);
  }
  remove(path: string): void {
    this.files.delete(path);
  }
  /** 列出開頭符合 prefix 的檔案，依名稱排序。 */
  list(prefix = ""): string[] {
    return [...this.files.keys()].filter((p) => p.startsWith(prefix)).sort();
  }

  /** 和上一個 checkpoint 相比，新增、修改或刪除了哪些檔案。空陣列代表沒有未提交的變更。 */
  status(): string[] {
    const head = this.commits.at(-1)?.files ?? {};
    const paths = new Set([...Object.keys(head), ...this.files.keys()]);
    return [...paths].filter((p) => head[p] !== this.files.get(p)).sort();
  }
  /** 建立 checkpoint。 */
  commit(message: string): Commit {
    const commit = { id: this.commits.length + 1, message, files: Object.fromEntries(this.files) };
    this.commits.push(commit);
    return commit;
  }
  /** 最近的 checkpoint 在最前面。 */
  log(limit = 20): string[] {
    return this.commits.slice(-limit).reverse().map((c) => `#${c.id} ${c.message}`);
  }
  /** 捨棄未提交的變更，回到上一個 checkpoint。 */
  reset(): void {
    const head = this.commits.at(-1);
    if (!head) throw new Error("還沒有任何 checkpoint");
    this.files = new Map(Object.entries(head.files));
  }
}
