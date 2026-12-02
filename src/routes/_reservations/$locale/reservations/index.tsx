import { createFileRoute } from "@tanstack/react-router";

import { ReservationBookingPage } from "@/components/plugins/reservations";
import { useReservationPreview } from "@/showroom/reservations/reservations-preview";
import { showroomHead } from "@/showroom/seo";

export const Route = createFileRoute("/_reservations/$locale/reservations/")({
  head: ({ match }) =>
    showroomHead({
      title: "Appointments and overnight bookings demo",
      description:
        "Try the React reservations plugin with sample appointments and overnight stays, available slots, guest details, and booking confirmations.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: BookingPreview,
});

function BookingPreview() {
  const { locale } = Route.useParams();
  const { mock, labels } = useReservationPreview(locale);
  return (
    <ReservationBookingPage
      key={`${mock.generation}-${locale}`}
      client={mock.publicClient}
      locale={locale}
      labels={labels}
      initialDate={mock.initialDate}
      className="showroom-page showroom-transient-content"
    />
  );
}
