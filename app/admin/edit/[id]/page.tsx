import { EditPostView } from "@/components/admin/edit-post-view";

/*
 * The edit page is static: one placeholder page is exported and public/_redirects serves it for
 * every /admin/edit/<id> URL (status 200, the URL stays as typed). EditPostView reads the real id
 * from the browser location and loads that post through the admin API.
 */
export function generateStaticParams(): Array<{ id: string }> {
  return [{ id: "placeholder" }];
}

export default function EditPostPage(): React.JSX.Element {
  return <EditPostView />;
}
