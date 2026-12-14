export interface PostSummary {
  id: string;
  title: string;
  summary?: string;
  author?: string;
  publishedAt: string;
  tags?: string[];
}

export interface Post extends PostSummary {
  body?: string;
  published?: boolean;
}

export interface PostStore {
  source: string;
  list(limit: number): Promise<PostSummary[]>;
  get(slug: string): Promise<Partial<Post> | undefined>;
}
