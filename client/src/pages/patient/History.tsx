import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { SymptomTable } from "../../components/shared";
import { Card, Empty, ErrorBox, Pagination, Spinner, useLoad } from "../../components/ui";
import type { Symptom } from "../../types";

const SIZE = 10;
export default function History() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api<{ items: Symptom[]; total: number }>(`/api/patients/${user!.patient_id}/symptoms?limit=${SIZE}&offset=${(page - 1) * SIZE}`), [page]);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-navy-900">Symptom history</h1><p className="mt-1 text-slate-600">Newest entries first.</p></div>
      <Card className="!p-0 overflow-hidden">
        {loading ? <Spinner /> : error || !data ? <div className="p-5"><ErrorBox message={error || "Could not load history."} onRetry={reload} /></div> :
          data.total === 0 ? <div className="p-5"><Empty title="No entries yet" hint="Record your first symptom to start building your history." action={<Link className="btn-primary" to="/patient/record">Record a symptom</Link>} /></div> : (
            <>
              <SymptomTable rows={data.items} />
              <Pagination page={page} pages={Math.max(1, Math.ceil(data.total / SIZE))} total={data.total} onPage={setPage} />
            </>
          )}
      </Card>
    </div>
  );
}
