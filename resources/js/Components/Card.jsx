import React from "react";

export function Card({ children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs ${className}`}>{children}</div>
  );
}

export function CardHeader({ children, className = "" }) {
  return (
    <div className={`px-4 py-3 border-b border-slate-200 dark:border-slate-800 ${className}`}>{children}</div>
  );
}

export function CardTitle({ children, className = "" }) {
  return (
    <h3 className={`text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50 ${className}`}>{children}</h3>
  );
}

export function CardBody({ children, className = "" }) {
  return (
    <div className={`px-4 py-3 ${className}`}>{children}</div>
  );
}
