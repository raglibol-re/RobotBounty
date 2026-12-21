export const egg = {
  create: "/demo/create",
  browse: "/demo/marketplace",
  brief: "/demo/bounty/eggs",
  upload: "/demo/bounty/eggs/submit",
  title: "Place six eggs into an egg container.",
  poster: "/media/egg-task.webp",
  samples: {
    firstPerson: "/media/eggs.webp",
    external: "/media/egg-task.webp",
  },
};

export function showEggExample(filter: string, search: string) {
  if (filter === "mine") return false;
  const text = `${egg.title} egg carton human demonstration two camera views video`.toLowerCase();
  return search.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}
