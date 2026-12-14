(() => {
  interface Post {
    id: string;
    title: string;
    summary?: string;
    author?: string;
    publishedAt: string;
    body?: string;
  }

  class HttpError extends Error {
    status: number;
    constructor(status: number) {
      super(`Request failed with ${status}`);
      this.status = status;
    }
  }

  const formatDate = (value: string): string => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  };

  const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<Record<string, string | undefined>> = {},
    ...children: Node[]
  ): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value !== undefined) Reflect.set(node, key, value);
    }
    node.append(...children);
    return node;
  };

  const getJson = async <T>(path: string): Promise<T> => {
    const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new HttpError(response.status);
    return (await response.json()) as T;
  };

  const showError = (target: HTMLElement, message: string, retry: () => void): void => {
    const button = element("button", { type: "button", textContent: "Retry" });
    button.addEventListener("click", retry);
    target.replaceChildren(element("p", { className: "state error", textContent: message }), button);
  };

  const metaLine = (post: Post): HTMLParagraphElement => {
    const parts = [formatDate(post.publishedAt), post.author].filter(Boolean);
    return element("p", { className: "meta", textContent: parts.join(" \u00b7 ") });
  };

  const postHref = (id: string): string => `/blog/post/?slug=${encodeURIComponent(id)}`;

  async function loadList(target: HTMLElement): Promise<void> {
    const limit = Number(target.dataset.limit) || 20;
    target.replaceChildren(element("p", { className: "state", textContent: "Loading posts..." }));
    try {
      const { posts } = await getJson<{ posts: Post[] }>(`/api/posts?limit=${limit}`);
      if (!posts.length) {
        target.replaceChildren(element("p", { className: "state", textContent: "No posts have been published yet." }));
        return;
      }
      const list = element("ul", { className: "post-list" });
      for (const post of posts) {
        const title = element("h3", {}, element("a", { href: postHref(post.id), textContent: post.title }));
        const item = element("li", {}, metaLine(post), title, element("p", { className: "summary", textContent: post.summary ?? "" }), element("p", { className: "more" }, element("a", { href: postHref(post.id), textContent: "Read article \u2192" })));
        list.append(item);
      }
      target.replaceChildren(list);
    } catch {
      showError(target, "Posts could not be loaded.", () => loadList(target));
    }
  }

  async function loadPost(target: HTMLElement): Promise<void> {
    const slug = new URLSearchParams(location.search).get("slug");
    if (!slug) {
      target.replaceChildren(element("p", { className: "state", textContent: "Choose a post from the list." }));
      return;
    }
    target.replaceChildren(element("p", { className: "state", textContent: "Loading post..." }));
    try {
      const { post } = await getJson<{ post: Post }>(`/api/posts/${encodeURIComponent(slug)}`);
      document.title = `${post.title} | Field Notes`;
      const paragraphs = String(post.body ?? "")
        .split(/\n{1,}/)
        .map((text) => text.trim())
        .filter(Boolean)
        .map((text) => element("p", { textContent: text }));
      target.replaceChildren(element("h1", { textContent: post.title }), metaLine(post), ...paragraphs);
    } catch (error) {
      if (error instanceof HttpError && (error.status === 404 || error.status === 400)) {
        target.replaceChildren(element("h1", { textContent: "Post not found" }), element("p", { className: "state", textContent: "That post doesn't exist or isn't published." }));
        return;
      }
      showError(target, "The post could not be loaded.", () => loadPost(target));
    }
  }

  document.querySelectorAll<HTMLElement>("[data-posts]").forEach(loadList);
  document.querySelectorAll<HTMLElement>("[data-post]").forEach(loadPost);
})();
