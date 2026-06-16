'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Trade } from '@/prisma/generated/prisma/browser'
import { createTradeWithDefaults } from '@/lib/trade-factory'
import { PlatformProcessorProps } from '../config/platforms'
import { processExecutions, GroupMode } from './warrior-engine'

const formatDuration = (seconds: number): string => {
    if (seconds === 0) return '0s'
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)
    const parts: string[] = []
    if (hours > 0) parts.push(`${hours}h`)
    if (minutes > 0) parts.push(`${minutes}m`)
    if (secs > 0 || parts.length === 0) parts.push(`${secs}s`)
    return parts.join(' ')
}

const MODES: { value: GroupMode; label: string }[] = [
    { value: 'normal', label: 'Normal' },
    { value: 'split', label: 'Split' },
    { value: 'merge', label: 'Merge' },
    { value: 'fifo', label: 'FIFO (every close)' },
]

export default function WarriorProcessor({
    csvData,
    processedTrades,
    setProcessedTrades,
    headers,
}: PlatformProcessorProps) {
    const [groupMode, setGroupMode] = useState<GroupMode>('normal')

    const process = useCallback(() => {
        const result = processExecutions(csvData, groupMode)
        const trades: Partial<Trade>[] = result.trades.map((rt) =>
            createTradeWithDefaults(rt) as Partial<Trade>
        )
        setProcessedTrades(trades)
    }, [csvData, groupMode, setProcessedTrades])

    useEffect(() => {
        process()
    }, [process])

    const totalPnL = useMemo(() =>
        processedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0),
    [processedTrades])

    const uniqueInstruments = useMemo(() =>
        Array.from(new Set(processedTrades.map(t => t.instrument))),
    [processedTrades])

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <div className="flex-1 overflow-auto">
                <div className="space-y-4 p-6">
                    {/* Grouping Mode */}
                    <div>
                        <h3 className="text-lg font-semibold mb-2">Grouping Mode</h3>
                        <div className="flex flex-wrap gap-4">
                            {MODES.map((mode) => (
                                <label key={mode.value} className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        name="groupMode"
                                        value={mode.value}
                                        checked={groupMode === mode.value}
                                        onChange={() => setGroupMode(mode.value)}
                                        className="accent-blue-600"
                                    />
                                    <span className="text-sm">{mode.label}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Warnings (from engine) */}
                    {(() => {
                        const result = processExecutions(csvData, groupMode)
                        if (result.warnings.length === 0) return null
                        return result.warnings.map((w, i) => (
                            <div key={i} className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-3 rounded-r text-sm" role="alert">
                                {w}
                            </div>
                        ))
                    })()}

                    {/* Summary */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        <div>
                            <h4 className="text-sm font-semibold text-gray-500">Total PnL</h4>
                            <p className={`text-xl font-bold ${totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${totalPnL.toFixed(2)}
                            </p>
                        </div>
                        <div>
                            <h4 className="text-sm font-semibold text-gray-500">Trade Count</h4>
                            <p className="text-xl font-bold">{processedTrades.length}</p>
                        </div>
                        <div>
                            <h4 className="text-sm font-semibold text-gray-500">Instruments</h4>
                            <p className="text-xl font-bold">{uniqueInstruments.length}</p>
                        </div>
                    </div>

                    {/* Preview Table */}
                    <div className="px-2">
                        <h3 className="text-lg font-semibold mb-2">Processed Trades</h3>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Instrument</TableHead>
                                    <TableHead>Qty</TableHead>
                                    <TableHead>Entry Price</TableHead>
                                    <TableHead>Close Price</TableHead>
                                    <TableHead>Entry Date</TableHead>
                                    <TableHead>Close Date</TableHead>
                                    <TableHead>PnL</TableHead>
                                    <TableHead>Duration</TableHead>
                                    <TableHead>Comment</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {processedTrades.map((trade) => (
                                    <TableRow key={trade.id || Math.random()}>
                                        <TableCell>{trade.instrument}</TableCell>
                                        <TableCell>{trade.quantity}</TableCell>
                                        <TableCell>{trade.entryPrice}</TableCell>
                                        <TableCell>{trade.closePrice || '-'}</TableCell>
                                        <TableCell>{trade.entryDate ? new Date(trade.entryDate).toLocaleString() : '-'}</TableCell>
                                        <TableCell>{trade.closeDate ? new Date(trade.closeDate).toLocaleString() : '-'}</TableCell>
                                        <TableCell className={trade.pnl && trade.pnl >= 0 ? 'text-green-600' : 'text-red-600'}>
                                            {trade.pnl?.toFixed(2)}
                                        </TableCell>
                                        <TableCell>{formatDuration(trade.timeInPosition || 0)}</TableCell>
                                        <TableCell className="max-w-[200px] truncate" title={trade.comment ?? undefined}>
                                            {trade.comment ?? '-'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Instruments */}
                    {uniqueInstruments.length > 0 && (
                        <div>
                            <h4 className="text-sm font-semibold text-gray-500 mb-2">Instruments</h4>
                            <div className="flex flex-wrap gap-2">
                                {uniqueInstruments.map((inst) => (
                                    <span key={inst} className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded text-sm">
                                        {inst}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
