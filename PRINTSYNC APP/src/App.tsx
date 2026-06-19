import React, { useState, useEffect } from "react";
import OrderManagement from "./components/OrderManagement";
import LayoutCerdas from "./components/LayoutCerdas";
import LayoutKertas from "./components/LayoutKertas";
import LayoutBanner from "./components/LayoutBanner";

export default function App() {
  const [currentPage, setCurrentPage] = useState<string>("order-management");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pageParam = params.get("page");
    if (pageParam === "layout-cerdas") {
      setCurrentPage("layout-cerdas");
    } else if (pageParam === "layout-kertas") {
      setCurrentPage("layout-kertas");
    } else if (pageParam === "layout-banner") {
      setCurrentPage("layout-banner");
    } else {
      setCurrentPage("order-management");
    }
  }, []);

  if (currentPage === "layout-cerdas") {
    return <LayoutCerdas />;
  }

  if (currentPage === "layout-kertas") {
    return <LayoutKertas />;
  }

  if (currentPage === "layout-banner") {
    return <LayoutBanner />;
  }

  return <OrderManagement />;
}

