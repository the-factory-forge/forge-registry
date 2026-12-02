import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { ReservationManagePage } from "@/components/plugins/reservations";
import { useReservationPreview } from "@/showroom/reservations/reservations-preview";
import { ShowroomLink } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";

const managementToken = z.string().min(1);

export const Route = createFileRoute("/_reservations/$locale/reservations/manage/$token")({
  params: {
    parse: ({ locale, token }) => {
      const result = managementToken.safeParse(token);
      return result.success ? { locale, token: result.data } : false;
    },
  },
  head: ({ match }) =>
    showroomHead({
      title: "Guest reservation management demo",
      description:
        "Preview the React guest reservation flow with sample booking details and host-controlled rescheduling and cancellation policies.",
      path: match.pathname,
      noIndex: true,
    }),
  component: ManagementPreview,
});

function ManagementPreview() {
  const { locale, token } = Route.useParams();
  const { mock, labels } = useReservationPreview(locale);
  return (
    <ReservationManagePage
      key={token}
      client={mock.managementClient(token)}
      backHref={`/${locale}/reservations`}
      linkComponent={ShowroomLink}
      locale={locale}
      labels={labels}
      className="showroom-page"
    />
  );
}
