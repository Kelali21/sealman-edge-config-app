import SectionLayout from "@/layouts/SectionLayout";
import { Boxes, History, ListFilter, Rocket, Wrench } from "lucide-react";

const DEPLOYMENT_TABS = [
  { label: "Deployment Definitions", path: "management", icon: Boxes },
  { label: "Target Rules", path: "target-rules", icon: ListFilter },
  { label: "Deployment Executions", path: "executions", icon: Rocket },
  { label: "History", path: "history", icon: History },
  { label: "Maintenance mode", path: "maintenance-mode", icon: Wrench },
];

export default function DeploymentsLayout() {
  return <SectionLayout tabs={DEPLOYMENT_TABS} />;
}
