import type { CodeLanguage } from "@/types/typing";

export interface CodeSnippet {
  title: string;
  code: string;
}

export const CODE_SNIPPETS: Record<CodeLanguage, CodeSnippet[]> = {
  javascript: [
    {
      title: "Array Debounce Helper",
      code: `function debounce(fn, delay = 200) { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); }; }`,
    },
    {
      title: "Fetch JSON with Timeout",
      code: `async function fetchJson(url) { const res = await fetch(url); if (!res.ok) throw new Error(res.statusText); return res.json(); }`,
    },
    {
      title: "Group Items by Key",
      code: `const groupBy = (items, key) => items.reduce((acc, item) => { const k = item[key]; (acc[k] ??= []).push(item); return acc; }, {});`,
    },
    {
      title: "Clamp Number Range",
      code: `const clamp = (value, min, max) => Math.min(max, Math.max(min, value));`,
    },
    {
      title: "Unique Sorted Numbers",
      code: `const uniqueSorted = (nums) => [...new Set(nums)].sort((a, b) => a - b);`,
    },
  ],
  python: [
    {
      title: "Frequency Counter",
      code: `def count_words(text: str) -> dict[str, int]: counts = {}; [counts.__setitem__(w, counts.get(w, 0) + 1) for w in text.split()]; return counts`,
    },
    {
      title: "Binary Search",
      code: `def binary_search(arr, target): lo, hi = 0, len(arr) - 1; return next((mid for _ in iter(int, 1) if lo <= hi and (mid := (lo + hi) // 2) >= 0 and (arr[mid] == target or ((lo := mid + 1) if arr[mid] < target else (hi := mid - 1)) and False)), -1)`,
    },
    {
      title: "Flatten Nested List",
      code: `def flatten(matrix: list[list[int]]) -> list[int]: return [item for row in matrix for item in row]`,
    },
    {
      title: "Read Lines Safely",
      code: `from pathlib import Path; lines = [line.strip() for line in Path("data.txt").read_text().splitlines() if line.strip()]`,
    },
    {
      title: "Fibonacci Generator",
      code: `def fib(n: int): a, b = 0, 1; [((yield a), a := b, b := a + b)[0] for _ in range(n)]`,
    },
  ],
  "html-css": [
    {
      title: "Flex Center Card",
      code: `<div class="card" style="display: flex; align-items: center; justify-content: center; gap: 1rem;"><span>BubbleTyping</span></div>`,
    },
    {
      title: "Responsive Grid",
      code: `.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1.5rem; padding: 1rem; }`,
    },
    {
      title: "Glassmorphism Panel",
      code: `.glass { background: rgba(255, 255, 255, 0.12); backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 16px; }`,
    },
    {
      title: "Accessible Button",
      code: `<button type="button" aria-label="Restart test" class="btn-primary">Restart</button>`,
    },
    {
      title: "Smooth Keyframe Pulse",
      code: `@keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }`,
    },
  ],
  bash: [
    {
      title: "Find Large Files",
      code: `find . -type f -size +10M -exec ls -lh {} + | sort -k5 -hr | head -n 10`,
    },
    {
      title: "Git Clean Branches",
      code: `git branch --merged main | grep -v "^*\\|main" | xargs -r git branch -d`,
    },
    {
      title: "Count Lines of Code",
      code: `find src -name "*.ts" -o -name "*.tsx" | xargs wc -l | tail -n 1`,
    },
    {
      title: "Check Port Listener",
      code: `ss -tulnp | grep ":3000" || echo "Port 3000 is free"`,
    },
    {
      title: "Tar Backup with Date",
      code: `tar -czf "backup-$(date +%Y-%m-%d).tar.gz" --exclude=node_modules ./src`,
    },
  ],
};
