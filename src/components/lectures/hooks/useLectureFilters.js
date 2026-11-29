import { useState, useMemo, useEffect } from 'react';

const FILTERS_STORAGE_KEY = 'lectureFilters';

const loadSavedFilters = () => {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export function useLectureFilters(lectures) {
  const [saved] = useState(loadSavedFilters);
  const [searchQuery, setSearchQuery] = useState(() => saved.searchQuery ?? '');
  const [selectedSection, setSelectedSection] = useState(() => saved.selectedSection ?? 'ALL');
  const [selectedYear, setSelectedYear] = useState(() => saved.selectedYear ?? 'ALL');
  const [selectedStatus, setSelectedStatus] = useState(() => saved.selectedStatus ?? 'ALL');
  const [viewMode, setViewMode] = useState(() => saved.viewMode ?? 'flat'); // 'flat' | 'grouped'
  const [collapsedSections, setCollapsedSections] = useState(() => saved.collapsedSections ?? {});

  useEffect(() => {
    try {
      localStorage.setItem(
        FILTERS_STORAGE_KEY,
        JSON.stringify({
          searchQuery,
          selectedSection,
          selectedYear,
          selectedStatus,
          viewMode,
          collapsedSections,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [searchQuery, selectedSection, selectedYear, selectedStatus, viewMode, collapsedSections]);

  const filteredLectures = useMemo(() => {
    return lectures.filter((lec) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = (lec.title || '').toLowerCase().includes(q);
        const matchesId = (lec.lecture_id || '').toLowerCase().includes(q);
        const matchesSection = (lec.section || '').toLowerCase().includes(q);
        const matchesSubSection = (lec.sub_section || '').toLowerCase().includes(q);
        const matchesNotes = (lec.notes || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesId && !matchesSection && !matchesSubSection && !matchesNotes) {
          return false;
        }
      }

      if (selectedSection !== 'ALL' && (lec.section || 'Uncategorized') !== selectedSection) {
        return false;
      }
      if (selectedYear !== 'ALL' && String(lec.year || '') !== selectedYear) {
        return false;
      }
      if (selectedStatus !== 'ALL' && lec.status !== selectedStatus) {
        return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const aDone = a.status === 'completed' ? 1 : 0;
      const bDone = b.status === 'completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return 0;
    });
  }, [lectures, searchQuery, selectedSection, selectedYear, selectedStatus]);

  const groupedSections = useMemo(() => {
    const groups = {};
    filteredLectures.forEach((lec) => {
      const secName = lec.section || 'General / Uncategorized';
      if (!groups[secName]) {
        groups[secName] = {
          sectionName: secName,
          sectionNo: lec.section_no || '',
          lectures: [],
          totalSeconds: 0,
          completedCount: 0
        };
      }
      groups[secName].lectures.push(lec);
      groups[secName].totalSeconds += lec.duration_seconds || 0;
      if (lec.status === 'completed') groups[secName].completedCount++;
    });

    Object.values(groups).forEach((g) => {
      g.lectures.sort((a, b) => {
        const aDone = a.status === 'completed' ? 1 : 0;
        const bDone = b.status === 'completed' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return 0;
      });
    });

    return Object.values(groups).sort((a, b) => {
      const numA = parseInt(a.sectionNo, 10);
      const numB = parseInt(b.sectionNo, 10);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.sectionName.localeCompare(b.sectionName);
    });
  }, [filteredLectures]);

  const toggleSectionCollapse = (secName) => {
    setCollapsedSections((prev) => ({ ...prev, [secName]: !prev[secName] }));
  };

  return {
    searchQuery,
    setSearchQuery,
    selectedSection,
    setSelectedSection,
    selectedYear,
    setSelectedYear,
    selectedStatus,
    setSelectedStatus,
    viewMode,
    setViewMode,
    collapsedSections,
    toggleSectionCollapse,
    filteredLectures,
    groupedSections
  };
}
