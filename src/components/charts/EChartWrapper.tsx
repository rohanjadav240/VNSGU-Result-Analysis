import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as echarts from 'echarts';
import { useTheme } from '../../context/ThemeContext';

export interface EChartHandle {
  getDataURL: (pixelRatio?: number) => string | null;
  getInstance: () => echarts.ECharts | null;
}

interface EChartWrapperProps {
  option: echarts.EChartsCoreOption;
  height?: number | string;
  className?: string;
  onChartClick?: (params: unknown) => void;
}

export const EChartWrapper = forwardRef<EChartHandle, EChartWrapperProps>(
  function EChartWrapper({ option, height = 320, className = '', onChartClick }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<echarts.ECharts | null>(null);
    const clickRef = useRef(onChartClick);
    clickRef.current = onChartClick;
    const { theme } = useTheme();

    useImperativeHandle(ref, () => ({
      getDataURL: (pixelRatio = 2) => {
        if (!instanceRef.current) return null;
        return instanceRef.current.getDataURL({
          type: 'png',
          pixelRatio,
          backgroundColor: theme === 'dark' ? '#0f172a' : '#f7f9f5',
        });
      },
      getInstance: () => instanceRef.current,
    }));

    useEffect(() => {
      if (!containerRef.current) return;
      if (theme !== 'dark') {
        echarts.registerTheme('leadnestLight', {
          color: ['#5880da', '#b6e865', '#92c3f7', '#1e242b', '#f5d64e', '#7b9de6', '#ec6b68'],
          backgroundColor: 'transparent',
          textStyle: {
            fontFamily: 'Urbanist, Inter, ui-sans-serif, system-ui, sans-serif',
            color: '#1e242b',
          },
        });
      } else {
        echarts.registerTheme('glassDark', {
          color: ['#60a5fa', '#34d399', '#a78bfa', '#fbbf24', '#38bdf8', '#fb7185', '#818cf8'],
          backgroundColor: 'transparent',
          textStyle: {
            fontFamily: 'Urbanist, Inter, ui-sans-serif, system-ui, sans-serif',
            color: '#e2e8f0',
          },
          categoryAxis: {
            axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.25)' } },
            axisLabel: { color: '#cbd5e1' },
          },
          valueAxis: {
            axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.25)' } },
            splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.12)' } },
            axisLabel: { color: '#cbd5e1' },
          },
          legend: {
            textStyle: { color: '#cbd5e1' },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            borderColor: 'rgba(255, 255, 255, 0.14)',
            textStyle: { color: '#f1f5f9' },
          },
        });
      }
      const chart = echarts.init(
        containerRef.current,
        theme === 'dark' ? 'glassDark' : 'leadnestLight',
        { renderer: 'canvas' },
      );
      instanceRef.current = chart;

      const handleClick = (params: unknown) => {
        clickRef.current?.(params);
      };
      chart.on('click', handleClick);

      const resizeObserver = new ResizeObserver(() => {
        chart.resize();
      });
      resizeObserver.observe(containerRef.current);

      return () => {
        resizeObserver.disconnect();
        chart.off('click', handleClick);
        chart.dispose();
        instanceRef.current = null;
      };
    }, [theme]);

    useEffect(() => {
      if (!instanceRef.current) return;
      const merged: echarts.EChartsCoreOption = {
        backgroundColor: 'transparent',
        ...option,
      };
      instanceRef.current.setOption(merged, { notMerge: true });
    }, [option, theme]);

    return (
      <div
        ref={containerRef}
        style={{ width: '100%', height: typeof height === 'number' ? `${height}px` : height }}
        className={className}
      />
    );
  },
);
