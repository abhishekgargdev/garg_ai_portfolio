import { ProjectsHomeSection } from '@/components/public/projects/projects-home-section';
import { projectsService } from '@/services/projects.service';

export async function ProjectsHomeContainer() {
  const { items } = await projectsService.getPublicProjectsForHome();
  if (items.length === 0) return null;

  const featuredItems = items.filter((project) => project.featured);
  const carouselItems =
    featuredItems.length >= 6 ? featuredItems.slice(0, 12) : items.slice(0, 12);

  return <ProjectsHomeSection items={carouselItems} totalCount={items.length} />;
}
