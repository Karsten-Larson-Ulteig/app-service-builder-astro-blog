(() => {
  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  };

  const element = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value !== undefined) node[key] = value;
    }
    node.append(...children);
    return node;
  };

  const getJson = async (path) => {
    const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      const error = new Error(`Request failed with ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  };

  const showError = (target, message, retry) => {
    const button = element("button", { type: "button", textContent: "Retry" });
    button.addEventListener("click", retry);
    target.replaceChildren(element("p", { className: "state error", textContent: message }), button);
  };

  const metaLine = (post) => {
    const parts = [formatDate(post.publishedAt), post.author].filter(Boolean);
    return element("p", { className: "meta", textContent: parts.join(" \u00b7 ") });
  };

  const postHref = (id) => `/blog/post/?slug=${encodeURIComponent(id)}`;

  async function loadList(target) {
    const limit = Number(target.dataset.limit) || 20;
    target.replaceChildren(element("p", { className: "state", textContent: "Loading posts..." }));
    try {
      const { posts } = await getJson(`/api/posts?limit=${limit}`);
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

  async function loadPost(target) {
    const slug = new URLSearchParams(location.search).get("slug");
    if (!slug) {
      target.replaceChildren(element("p", { className: "state", textContent: "Choose a post from the list." }));
      return;
    }
    target.replaceChildren(element("p", { className: "state", textContent: "Loading post..." }));
    try {
      const { post } = await getJson(`/api/posts/${encodeURIComponent(slug)}`);
      document.title = `${post.title} | Field Notes`;
      const paragraphs = String(post.body ?? "")
        .split(/\n{1,}/)
        .map((text) => text.trim())
        .filter(Boolean)
        .map((text) => element("p", { textContent: text }));
      target.replaceChildren(element("h1", { textContent: post.title }), metaLine(post), ...paragraphs);
    } catch (error) {
      if (error.status === 404 || error.status === 400) {
        target.replaceChildren(element("h1", { textContent: "Post not found" }), element("p", { className: "state", textContent: "That post doesn't exist or isn't published." }));
        return;
      }
      showError(target, "The post could not be loaded.", () => loadPost(target));
    }
  }

  document.querySelectorAll("[data-posts]").forEach(loadList);
  document.querySelectorAll("[data-post]").forEach(loadPost);
})();
