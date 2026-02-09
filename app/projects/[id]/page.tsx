import { ProjectWorkspace } from "@/components/project-workspace";

interface PageProps {
  params: {
    id: string;
  };
}

export default function ProjectDetailPage({ params }: PageProps) {
  return <ProjectWorkspace projectId={params.id} />;
}
