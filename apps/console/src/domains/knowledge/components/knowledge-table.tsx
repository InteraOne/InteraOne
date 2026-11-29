import { useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Eye,
  RefreshCw,
  Trash2,
  FileText,
  File,
  Link as LinkIcon,
  CheckCircle,
  Clock,
  XCircle,
  X,
} from "lucide-react";
import type { KnowledgeBase } from "../types/types";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/shared/ui/pagination";
import { usePagination } from "@/shared/hooks/usePagination";

interface KnowledgeTableProps {
  knowledgeItems: KnowledgeBase[];
  onViewItem: (item: KnowledgeBase) => void;
  onReindexItem: (item: KnowledgeBase) => void;
  onDeleteItem: (item: KnowledgeBase) => void;
  onRetryItem: (item: KnowledgeBase) => void;
}

export function KnowledgeTable({
  knowledgeItems,
  onViewItem,
  onReindexItem,
  onDeleteItem,
  onRetryItem,
}: KnowledgeTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  const filteredItems = useMemo(() => {
    let result = [...knowledgeItems];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (item) =>
          item.title.toLowerCase().includes(query) ||
          item.description?.toLowerCase().includes(query),
      );
    }

    if (statusFilter !== "all") {
      result = result.filter((item) => item.status === statusFilter);
    }

    if (sourceFilter !== "all") {
      result = result.filter((item) => item.source === sourceFilter);
    }

    return result;
  }, [knowledgeItems, searchQuery, statusFilter, sourceFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== "" || statusFilter !== "all" || sourceFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setSourceFilter("all");
  };

  const {
    currentItems: paginatedItems,
    currentPage,
    totalPages,
    pageNumbers,
    goToPage,
    goToNext,
    goPrev,
    startItem,
    endItem,
    totalItems,
  } = usePagination(filteredItems, 10, [searchQuery, statusFilter, sourceFilter]);

  const getSourceIcon = (source: string) => {
    switch (source) {
      case "text":
        return <FileText className="h-4 w-4" />;
      case "pdf":
      case "docx":
        return <File className="h-4 w-4" />;
      case "url":
        return <LinkIcon className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "indexed":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-500/10 text-green-500 text-xs font-medium">
            <CheckCircle className="h-3 w-3" />
            Indexed
          </span>
        );
      case "indexing":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-yellow-500/10 text-yellow-500 text-xs font-medium">
            <Clock className="h-3 w-3 animate-spin" />
            Indexing
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/10 text-red-500 text-xs font-medium">
            <XCircle className="h-3 w-3" />
            Failed
          </span>
        );
      case "pending":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-secondary/10 text-muted-foreground text-xs font-medium">
            <Clock className="h-3 w-3" />
            Pending
          </span>
        );
      case "queued":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-500/10 text-blue-500 text-xs font-medium">
            <Clock className="h-3 w-3" />
            Queued
          </span>
        );
      default:
        return null;
    }
  };

  const formatLastIndexed = (date?: Date) => {
    if (!date) return "—";
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return "Just now";
  };

  return (
    <div className="border rounded-lg overflow-hidden">
      <table className="w-full">
        <thead className="bg-muted/50">
          <tr className="border-b border-border">
            <th className="px-4 py-3 text-left">
              <div className="space-y-2">
                <div className="font-medium text-foreground">Title</div>
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 text-xs cursor-text"
                />
              </div>
            </th>
            <th className="px-4 py-3 text-left">
              <div className="space-y-2">
                <div className="font-medium text-foreground">Source</div>
                <Select
                  value={sourceFilter}
                  onValueChange={(value) => setSourceFilter(value)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="text">Text</SelectItem>
                    <SelectItem value="pdf">PDF</SelectItem>
                    <SelectItem value="docx">DOCX</SelectItem>
                    <SelectItem value="url">URL</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </th>
            <th className="px-4 py-3 text-left">
              <div className="space-y-2">
                <div className="font-medium text-foreground">Status</div>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="indexed">Indexed</SelectItem>
                    <SelectItem value="indexing">Indexing</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </th>
            <th className="px-4 py-3 text-left">
              <div className="font-medium text-foreground">Last Indexed</div>
            </th>
            <th className="px-4 py-3 text-left">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">Actions</span>
                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-6 text-xs cursor-pointer"
                  >
                    <X className="h-3 w-3 mr-1" />
                    Clear
                  </Button>
                )}
              </div>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {paginatedItems.length > 0 ? (
            paginatedItems.map((item) => (
              <tr
                key={item._id}
                className="hover:bg-muted/30 transition-colors cursor-pointer"
                onClick={() => onViewItem(item)}
              >
                <td className="px-4 py-3">
                  <div>
                    <div className="font-medium text-foreground">
                      {item.title}
                    </div>
                    {item.description && (
                      <div className="text-sm text-muted-foreground line-clamp-1 mt-1">
                        {item.description}
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-foreground">
                    {getSourceIcon(item.source)}
                    <span className="uppercase">{item.source}</span>
                  </div>
                </td>
                <td className="px-4 py-3">{getStatusBadge(item.status)}</td>
                <td className="px-4 py-3">
                  <span className="text-sm text-muted-foreground">
                    {formatLastIndexed(item.lastIndexed)}
                  </span>
                </td>
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onViewItem(item)}
                      className="h-8 cursor-pointer"
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                    {item.status === "failed" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRetryItem(item)}
                        className="h-8 text-yellow-600 hover:text-yellow-700 cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4 mr-1" />
                        Retry
                      </Button>
                    ) : item.status === "indexed" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onReindexItem(item)}
                        className="h-8 cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4 mr-1" />
                        Re-index
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDeleteItem(item)}
                      className="h-8 text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="px-4 py-12 text-center">
                <div className="text-muted-foreground">
                  {hasActiveFilters
                    ? "No knowledge items match your filters"
                    : "No knowledge items yet"}
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {totalItems > 0 && (
        <div className="flex flex-col items-center gap-2 px-4 py-4 border-t border-border">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  onClick={goPrev}
                  aria-disabled={currentPage === 1}
                  className={currentPage === 1 ? "opacity-40 pointer-events-none" : "cursor-pointer"}
                />
              </PaginationItem>

              {pageNumbers.map((page, idx) =>
                page === "..." ? (
                  <PaginationItem key={`ellipsis-${idx}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={page}>
                    <PaginationLink
                      isActive={page === currentPage}
                      onClick={() => goToPage(page as number)}
                      className="cursor-pointer"
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                ),
              )}

              <PaginationItem>
                <PaginationNext
                  onClick={goToNext}
                  aria-disabled={currentPage === totalPages}
                  className={currentPage === totalPages ? "opacity-40 pointer-events-none" : "cursor-pointer"}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>

          <p className="text-xs text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">{startItem}–{endItem}</span>{" "}
            of{" "}
            <span className="font-medium text-foreground">{totalItems}</span>{" "}
            items
          </p>
        </div>
      )}
    </div>
  );
}
