import React, { useState } from "react";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Reports } from "./pages/Reports";

type Page = "home" | "history";

export default function App() {
  const [page, setPage] = useState<Page>("home");

  return (
    <Layout page={page} onNav={setPage}>
      {page === "home" ? <Home /> : <Reports />}
    </Layout>
  );
}
