import React, { lazy, ReactNode, Suspense } from "react";
import { OpenSessionContext } from "./useOpenSession";
import { useOpenSessionController } from "./useOpenSessionController";

const ParquetReader = lazy(() => import("./ParquetReader").then(({ ParquetReader }) => ({ default: ParquetReader })));

export function OpenSessionProvider({ children }: { children: ReactNode }): JSX.Element {
  const { api, parquet, loadRows, setReadStatus } = useOpenSessionController();
  return <OpenSessionContext.Provider value={api}>
    {children}
    {parquet && <Suspense fallback={null}>
      <ParquetReader recording={parquet} onLoadRows={loadRows} onStatus={setReadStatus} />
    </Suspense>}
  </OpenSessionContext.Provider>;
}
