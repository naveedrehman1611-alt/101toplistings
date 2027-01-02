/** Posts | Blog categories | Authors, above the blog tables. */
export const BLOG_TABS = (active: 'posts' | 'cats' | 'authors') => [
  { label: 'Posts', href: '/admin/blog', active: active === 'posts' },
  { label: 'Blog categories', href: '/admin/blog/categories', active: active === 'cats' },
  { label: 'Authors', href: '/admin/blog/authors', active: active === 'authors' },
];
