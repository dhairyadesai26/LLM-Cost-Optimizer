import { useState } from "react";
import type { Report } from "../domain/estimate";
import { encodeReport } from "../domain/share";
import type { WorkloadLine } from "../domain/workload";
import { LeadForm } from "./LeadForm";
import { ReportView } from "./Report";
import { ShareReport } from "./ShareReport";

type Props = { lines: WorkloadLine[]; report: Report; onEdit: () => void };

export default function DetailedReport({ lines, report, onEdit }: Props) {
  // Opening a report creates one link. Returning to the editor closes this report.
  const [token] = useState(() => {
    try {
      return encodeReport(lines, report.scenario);
    } catch {
      return null;
    }
  });
  return (
    <ReportView
      lines={lines}
      report={report}
      onEdit={onEdit}
      contact={token && <LeadForm token={token} followUp={report.followUp} />}
      share={token ? <ShareReport token={token} /> : <p>Sharing is unavailable for this report.</p>}
    />
  );
}
