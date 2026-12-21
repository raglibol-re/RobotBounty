export const homeFilm = {
  poster: "/media/operator-poster.webp",
  film: "/media/operator-film.mp4",
  closingPoster: "/media/eggs.webp",
};

export interface CollectionItem {
  title: string;
  description: string;
  src: `/media/${string}`;
  alt: string;
  source: string;
  credit: string;
  portrait?: boolean;
  license?: { label: string; url: string };
}

export const environments: CollectionItem[] = [
  {
    title: "Data factories",
    description: "Operators repeat a task at dedicated stations, changing one detail at a time.",
    src: "/media/factories.webp",
    alt: "Illustration of operators wearing headsets at a row of robot workstations",
    source: "https://adamohq.com/blog/adamo-manifesto-teleoperation",
    credit: "Illustration · Adamo",
  },
  {
    title: "Households",
    description: "A familiar task like preparing fruit looks different in every kitchen.",
    src: "/media/residential.webp",
    alt: "A cook wearing a head-mounted phone while preparing fruit",
    source: "https://thecsrjournal.in/rs-250-an-hour-for-housework-how-ai-is-turning-daily-tasks-into-data",
    credit: "The CSR Journal",
  },
  {
    title: "Commercial and industrial",
    description: "Skilled workers show how they handle tools and materials on the job.",
    src: "/media/industrial-workshop.webp",
    alt: "Junior wearing a first-person camera at a woodworking bench",
    portrait: true,
    source: "https://flambra.com/blog/1m-hours-egocentric-data-collected-latam",
    credit: "Flambra",
  },
];

export const dataTypes: CollectionItem[] = [
  {
    title: "Teleoperation",
    description: "An operator guides a robot. Its cameras record what it sees alongside the commands that move it.",
    src: "/media/teleoperation.webp",
    alt: "An operator with handheld controllers guiding two arms at a workbench",
    source: "https://www.linkedin.com/pulse/best-teleoperation-system-robot-data-collection-neuracoreai-pdfec/",
    credit: "Neuracore",
  },
  {
    title: "Egocentric video",
    description: "A wearable camera records a task from the person’s point of view, showing both hands and the objects they handle.",
    src: "/media/egocentric.webp",
    alt: "A demonstrator adjusting an Instacore camera rig on a mannequin",
    source: "https://www.linkedin.com/posts/rickspair_instawork-gigworkers-wearabletech-share-7470054999692161024-7YO0/",
    credit: "Rick Spair · Instawork Instacore",
  },
  {
    title: "Handheld grippers",
    description: "A person uses a portable gripper to record how they approach, grasp and release an object.",
    src: "/media/data-umi.webp",
    alt: "A hand holding an assembled GEAR UMI gripper with its recording cameras attached",
    source: "https://research.nvidia.com/labs/gear/hardware-prototypes/GEAR_UMI/index.html",
    credit: "Adapted from NVIDIA GEAR",
    license: { label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  },
  {
    title: "Robot-specific data",
    description: "A recording captures the movements and sensor readings of the exact robot a team wants to train.",
    src: "/media/so101-cutlery.webp",
    alt: "Our SO-101 arm moving a spoon over a cutlery tray",
    source: "/media/operator-film.mp4",
    credit: "RobotBounty · SO-101 footage",
  },
  {
    title: "Simulation",
    description: "A virtual arm repeats a task in a controlled scene. Our current evaluator checks whether the blue block stays on the green one.",
    src: "/media/stacked.webp",
    alt: "A simulated SO-101 arm with blue and green blocks",
    source: "/bounty/1",
    credit: "RobotBounty · View testnet example",
  },
];
