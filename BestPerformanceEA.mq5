//+------------------------------------------------------------------+
//|                                           BestPerformanceEA.mq5  |
//|                          Multi-Strategy Expert Advisor for MT5   |
//|        Features: Signal Scoring, MTF, Dynamic Risk, Smart Mgmt  |
//+------------------------------------------------------------------+
#property copyright   "Best Performance EA"
#property link        ""
#property version     "1.00"
#property strict

#include <Trade\Trade.mqh>
#include <Trade\PositionInfo.mqh>
#include <Trade\SymbolInfo.mqh>

//+------------------------------------------------------------------+
//| INPUT PARAMETERS                                                 |
//+------------------------------------------------------------------+

// --- Identity ---
input group "=== IDENTITY ==="
input long    InpMagicNumber      = 202501;          // Magic Number

// --- Moving Average ---
input group "=== MOVING AVERAGE ==="
input int     InpMAFastPeriod     = 10;              // MA Fast Period
input int     InpMASlowPeriod     = 50;              // MA Slow Period
input ENUM_MA_METHOD InpMAMethod  = MODE_EMA;        // MA Method
input ENUM_APPLIED_PRICE InpMAPrice = PRICE_CLOSE;   // MA Applied Price

// --- RSI ---
input group "=== RSI ==="
input int     InpRSIPeriod        = 14;              // RSI Period
input double  InpRSIOversold      = 30.0;            // RSI Oversold Level
input double  InpRSIOverbought    = 70.0;            // RSI Overbought Level

// --- Bollinger Bands ---
input group "=== BOLLINGER BANDS ==="
input int     InpBBPeriod         = 20;              // BB Period
input double  InpBBDeviation      = 2.0;             // BB Deviation

// --- MACD ---
input group "=== MACD ==="
input int     InpMACDFast         = 12;              // MACD Fast EMA
input int     InpMACDSlow         = 26;              // MACD Slow EMA
input int     InpMACDSignal       = 9;               // MACD Signal Period

// --- Risk Management ---
input group "=== RISK MANAGEMENT ==="
input double  InpRiskPercent      = 1.0;             // Base Risk Percent (0.5 - 3.0)
input double  InpMaxDailyDrawdown = 5.0;             // Max Daily Drawdown (%)
input int     InpMaxPositions     = 5;               // Max Simultaneous Positions
input double  InpPortfolioRiskMax = 10.0;            // Max Portfolio Risk (%)
input int     InpATRPeriod        = 14;              // ATR Period for Sizing

// --- Position Management ---
input group "=== POSITION MANAGEMENT ==="
input int     InpBreakevenPips    = 25;              // Breakeven Trigger (pips)
input int     InpPartialClosePips = 40;              // Partial Close Trigger (pips)
input double  InpPartialClosePct  = 50.0;            // Partial Close Percent
input int     InpTrailingPips     = 30;              // Trailing Stop (pips)
input int     InpTrailingStep     = 10;              // Trailing Step (pips)

// --- Signal Quality ---
input group "=== SIGNAL QUALITY ==="
input int     InpMinScore         = 60;              // Minimum Score to Trade (0-100)

// --- Trading Session ---
input group "=== TRADING SESSION ==="
input string  InpSessionStart     = "08:00";         // Session Start (server time HH:MM)
input string  InpSessionEnd       = "20:00";         // Session End (server time HH:MM)

//+------------------------------------------------------------------+
//| GLOBAL VARIABLES & HANDLES                                       |
//+------------------------------------------------------------------+

// Trade objects
CTrade        trade;
CPositionInfo posInfo;
CSymbolInfo   symInfo;

// --- Indicator handles (M5) ---
int handleMA_Fast_M5   = INVALID_HANDLE;
int handleMA_Slow_M5   = INVALID_HANDLE;
int handleRSI_M5       = INVALID_HANDLE;
int handleBB_M5        = INVALID_HANDLE;
int handleMACD_M5      = INVALID_HANDLE;
int handleATR_M5       = INVALID_HANDLE;

// --- Indicator handles (H1 - confirmation) ---
int handleMA_Fast_H1   = INVALID_HANDLE;
int handleMA_Slow_H1   = INVALID_HANDLE;
int handleRSI_H1       = INVALID_HANDLE;
int handleMACD_H1      = INVALID_HANDLE;

// --- Indicator handles (H4 - confirmation) ---
int handleMA_Fast_H4   = INVALID_HANDLE;
int handleMA_Slow_H4   = INVALID_HANDLE;
int handleRSI_H4       = INVALID_HANDLE;

// --- State variables ---
static datetime lastTickTime   = 0;
static datetime dailyResetTime = 0;
static double   dailyStartBalance = 0;
static double   dynamicRiskPct = 0;

// --- Performance tracking ---
static int      totalTrades    = 0;
static int      winTrades      = 0;
static double   winRate        = 0.5;  // Start at 50%

// --- Pip value ---
double pipValue = 0.0;
double pointValue = 0.0;

// --- Session hours ---
int sessionStartHour = 8, sessionStartMin = 0;
int sessionEndHour   = 20, sessionEndMin  = 0;

//+------------------------------------------------------------------+
//| EXPERT INITIALIZATION                                            |
//+------------------------------------------------------------------+
int OnInit()
{
   // Setup trade object
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(10);
   trade.SetTypeFilling(ORDER_FILLING_FOK);

   // Symbol info
   symInfo.Name(_Symbol);
   symInfo.Refresh();

   // Compute pip/point values
   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   pointValue = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   pipValue   = (digits == 3 || digits == 5) ? pointValue * 10.0 : pointValue;

   // Parse session times
   if(!ParseSessionTime(InpSessionStart, sessionStartHour, sessionStartMin) ||
      !ParseSessionTime(InpSessionEnd,   sessionEndHour,   sessionEndMin))
   {
      Print("ERROR: Invalid session time format. Use HH:MM");
      return INIT_FAILED;
   }

   // --- Create indicator handles (cached, never recreated) ---

   // M5 handles
   handleMA_Fast_M5 = iMA(_Symbol, PERIOD_M5, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_M5 = iMA(_Symbol, PERIOD_M5, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_M5     = iRSI(_Symbol, PERIOD_M5, InpRSIPeriod, InpMAPrice);
   handleBB_M5      = iBands(_Symbol, PERIOD_M5, InpBBPeriod, 0, InpBBDeviation, InpMAPrice);
   handleMACD_M5    = iMACD(_Symbol, PERIOD_M5, InpMACDFast, InpMACDSlow, InpMACDSignal, InpMAPrice);
   handleATR_M5     = iATR(_Symbol, PERIOD_M5, InpATRPeriod);

   // H1 handles (confirmation)
   handleMA_Fast_H1 = iMA(_Symbol, PERIOD_H1, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_H1 = iMA(_Symbol, PERIOD_H1, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_H1     = iRSI(_Symbol, PERIOD_H1, InpRSIPeriod, InpMAPrice);
   handleMACD_H1    = iMACD(_Symbol, PERIOD_H1, InpMACDFast, InpMACDSlow, InpMACDSignal, InpMAPrice);

   // H4 handles (confirmation)
   handleMA_Fast_H4 = iMA(_Symbol, PERIOD_H4, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_H4 = iMA(_Symbol, PERIOD_H4, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_H4     = iRSI(_Symbol, PERIOD_H4, InpRSIPeriod, InpMAPrice);

   // Validate all handles
   if(handleMA_Fast_M5 == INVALID_HANDLE || handleMA_Slow_M5 == INVALID_HANDLE ||
      handleRSI_M5     == INVALID_HANDLE || handleBB_M5      == INVALID_HANDLE ||
      handleMACD_M5    == INVALID_HANDLE || handleATR_M5     == INVALID_HANDLE ||
      handleMA_Fast_H1 == INVALID_HANDLE || handleMA_Slow_H1 == INVALID_HANDLE ||
      handleRSI_H1     == INVALID_HANDLE || handleMACD_H1    == INVALID_HANDLE ||
      handleMA_Fast_H4 == INVALID_HANDLE || handleMA_Slow_H4 == INVALID_HANDLE ||
      handleRSI_H4     == INVALID_HANDLE)
   {
      Print("ERROR: Failed to create one or more indicator handles.");
      return INIT_FAILED;
   }

   // Initial daily state
   DailyReset();

   Print("Best Performance EA initialized. Magic: ", InpMagicNumber,
         " | Symbol: ", _Symbol,
         " | Session: ", InpSessionStart, " - ", InpSessionEnd);
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| EXPERT DEINITIALIZATION                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   // Release all indicator handles
   ReleaseHandle(handleMA_Fast_M5);
   ReleaseHandle(handleMA_Slow_M5);
   ReleaseHandle(handleRSI_M5);
   ReleaseHandle(handleBB_M5);
   ReleaseHandle(handleMACD_M5);
   ReleaseHandle(handleATR_M5);
   ReleaseHandle(handleMA_Fast_H1);
   ReleaseHandle(handleMA_Slow_H1);
   ReleaseHandle(handleRSI_H1);
   ReleaseHandle(handleMACD_H1);
   ReleaseHandle(handleMA_Fast_H4);
   ReleaseHandle(handleMA_Slow_H4);
   ReleaseHandle(handleRSI_H4);

   Print("Best Performance EA deinitialized. Reason: ", reason);
}

//+------------------------------------------------------------------+
//| ONTICK — Main Loop                                               |
//+------------------------------------------------------------------+
void OnTick()
{
   // --- Redundancy guard: only process new ticks ---
   MqlTick tick;
   if(!SymbolInfoTick(_Symbol, tick)) return;
   if(tick.time == lastTickTime) return;
   lastTickTime = tick.time;

   // --- Daily reset check ---
   CheckDailyReset();

   // --- Daily drawdown guard ---
   if(IsDailyDrawdownBreached()) return;

   // --- Manage existing positions FIRST (before new signals) ---
   ManageOpenPositions();

   // --- Check trading session ---
   if(!IsInTradingSession()) return;

   // --- Max positions guard ---
   if(CountMagicPositions() >= InpMaxPositions) return;

   // --- Portfolio risk guard ---
   if(GetPortfolioRiskPercent() >= InpPortfolioRiskMax) return;

   // --- Compute signal scores ---
   int buyScore  = 0;
   int sellScore = 0;
   ComputeSignalScore(buyScore, sellScore);

   // --- Execute trades if score threshold met ---
   if(buyScore >= InpMinScore)
      ExecuteTrade(ORDER_TYPE_BUY, buyScore);
   else if(sellScore >= InpMinScore)
      ExecuteTrade(ORDER_TYPE_SELL, sellScore);
}

//+------------------------------------------------------------------+
//| SIGNAL SCORING ENGINE                                            |
//| Each strategy contributes up to 25 points (total max = 100)     |
//+------------------------------------------------------------------+
void ComputeSignalScore(int &buyScore, int &sellScore)
{
   buyScore  = 0;
   sellScore = 0;

   // ---------------------------------------------------------------
   // 1. MA CROSSOVER (weight: 25)
   // ---------------------------------------------------------------
   double maFast_M5[], maSlow_M5[];
   double maFast_H1[], maSlow_H1[];
   double maFast_H4[], maSlow_H4[];

   ArraySetAsSeries(maFast_M5, true); ArraySetAsSeries(maSlow_M5, true);
   ArraySetAsSeries(maFast_H1, true); ArraySetAsSeries(maSlow_H1, true);
   ArraySetAsSeries(maFast_H4, true); ArraySetAsSeries(maSlow_H4, true);

   if(CopyBuffer(handleMA_Fast_M5, 0, 0, 3, maFast_M5) < 3) return;
   if(CopyBuffer(handleMA_Slow_M5, 0, 0, 3, maSlow_M5) < 3) return;
   if(CopyBuffer(handleMA_Fast_H1, 0, 0, 2, maFast_H1) < 2) return;
   if(CopyBuffer(handleMA_Slow_H1, 0, 0, 2, maSlow_H1) < 2) return;
   if(CopyBuffer(handleMA_Fast_H4, 0, 0, 2, maFast_H4) < 2) return;
   if(CopyBuffer(handleMA_Slow_H4, 0, 0, 2, maSlow_H4) < 2) return;

   // M5 crossover (15 pts)
   bool maBullCross_M5 = (maFast_M5[1] <= maSlow_M5[1] && maFast_M5[0] > maSlow_M5[0]);
   bool maBearCross_M5 = (maFast_M5[1] >= maSlow_M5[1] && maFast_M5[0] < maSlow_M5[0]);
   // M5 trend alignment (extra 5 pts)
   bool maBullAlign_M5 = (maFast_M5[0] > maSlow_M5[0]);
   bool maBearAlign_M5 = (maFast_M5[0] < maSlow_M5[0]);
   // H1 trend (3 pts)
   bool maBullH1 = (maFast_H1[0] > maSlow_H1[0]);
   bool maBearH1 = (maFast_H1[0] < maSlow_H1[0]);
   // H4 trend (2 pts)
   bool maBullH4 = (maFast_H4[0] > maSlow_H4[0]);
   bool maBearH4 = (maFast_H4[0] < maSlow_H4[0]);

   int maScore = 0;
   if(maBullCross_M5) maScore = 15;
   else if(maBullAlign_M5) maScore = 10;
   if(maBullH1 && maScore > 0) maScore += 5;
   if(maBullH4 && maScore > 0) maScore += 5;
   buyScore += MathMin(maScore, 25);

   maScore = 0;
   if(maBearCross_M5) maScore = 15;
   else if(maBearAlign_M5) maScore = 10;
   if(maBearH1 && maScore > 0) maScore += 5;
   if(maBearH4 && maScore > 0) maScore += 5;
   sellScore += MathMin(maScore, 25);

   // ---------------------------------------------------------------
   // 2. RSI MOMENTUM & REVERSAL (weight: 25)
   // ---------------------------------------------------------------
   double rsi_M5[], rsi_H1[], rsi_H4[];
   ArraySetAsSeries(rsi_M5, true);
   ArraySetAsSeries(rsi_H1, true);
   ArraySetAsSeries(rsi_H4, true);

   if(CopyBuffer(handleRSI_M5, 0, 0, 3, rsi_M5) < 3) return;
   if(CopyBuffer(handleRSI_H1, 0, 0, 2, rsi_H1) < 2) return;
   if(CopyBuffer(handleRSI_H4, 0, 0, 2, rsi_H4) < 2) return;

   int rsiScore = 0;
   // Oversold reversal on M5 (15 pts)
   bool rsiOversoldReversal = (rsi_M5[2] < InpRSIOversold && rsi_M5[1] < InpRSIOversold && rsi_M5[0] > InpRSIOversold);
   // RSI momentum: rising from mid zone (10 pts)
   bool rsiMomentumBull    = (rsi_M5[0] > 50 && rsi_M5[0] > rsi_M5[1] && rsi_H1[0] > 50);

   if(rsiOversoldReversal)           rsiScore += 15;
   else if(rsiMomentumBull)          rsiScore += 10;
   // H1 RSI confirmation
   if(rsi_H1[0] > 45 && rsiScore > 0) rsiScore += 5;
   // H4 RSI confirmation
   if(rsi_H4[0] > 45 && rsiScore > 0) rsiScore += 5;
   buyScore += MathMin(rsiScore, 25);

   rsiScore = 0;
   bool rsiOverboughtReversal = (rsi_M5[2] > InpRSIOverbought && rsi_M5[1] > InpRSIOverbought && rsi_M5[0] < InpRSIOverbought);
   bool rsiMomentumBear       = (rsi_M5[0] < 50 && rsi_M5[0] < rsi_M5[1] && rsi_H1[0] < 50);

   if(rsiOverboughtReversal)          rsiScore += 15;
   else if(rsiMomentumBear)           rsiScore += 10;
   if(rsi_H1[0] < 55 && rsiScore > 0) rsiScore += 5;
   if(rsi_H4[0] < 55 && rsiScore > 0) rsiScore += 5;
   sellScore += MathMin(rsiScore, 25);

   // ---------------------------------------------------------------
   // 3. BOLLINGER BANDS BREAKOUT/REVERSION (weight: 25)
   // ---------------------------------------------------------------
   double bbUpper[], bbMiddle[], bbLower[];
   ArraySetAsSeries(bbUpper,  true);
   ArraySetAsSeries(bbMiddle, true);
   ArraySetAsSeries(bbLower,  true);

   if(CopyBuffer(handleBB_M5, 1, 0, 3, bbUpper)  < 3) return;
   if(CopyBuffer(handleBB_M5, 0, 0, 3, bbMiddle) < 3) return;
   if(CopyBuffer(handleBB_M5, 2, 0, 3, bbLower)  < 3) return;

   double closeM5[];
   ArraySetAsSeries(closeM5, true);
   if(CopyClose(_Symbol, PERIOD_M5, 0, 3, closeM5) < 3) return;

   int bbScore = 0;
   // Lower band touch → reversal buy (20 pts)
   bool bbBullTouch   = (closeM5[1] <= bbLower[1] && closeM5[0] > bbLower[0]);
   // Price crosses back above middle from below (10 pts)
   bool bbBullMidCross = (closeM5[1] < bbMiddle[1] && closeM5[0] > bbMiddle[0]);
   // Breakout above upper band (momentum buy) (15 pts)
   bool bbBullBreak   = (closeM5[1] < bbUpper[1] && closeM5[0] > bbUpper[0]);

   if(bbBullTouch)       bbScore = 20;
   else if(bbBullBreak)  bbScore = 15;
   else if(bbBullMidCross) bbScore = 10;
   buyScore += MathMin(bbScore, 25);

   bbScore = 0;
   bool bbBearTouch    = (closeM5[1] >= bbUpper[1] && closeM5[0] < bbUpper[0]);
   bool bbBearMidCross = (closeM5[1] > bbMiddle[1] && closeM5[0] < bbMiddle[0]);
   bool bbBearBreak    = (closeM5[1] > bbLower[1] && closeM5[0] < bbLower[0]);

   if(bbBearTouch)       bbScore = 20;
   else if(bbBearBreak)  bbScore = 15;
   else if(bbBearMidCross) bbScore = 10;
   sellScore += MathMin(bbScore, 25);

   // ---------------------------------------------------------------
   // 4. MACD DIVERGENCE & CROSSOVER (weight: 25)
   // ---------------------------------------------------------------
   double macdMain_M5[], macdSignal_M5[], macdHist_M5[];
   double macdMain_H1[], macdSignal_H1[], macdHist_H1[];
   ArraySetAsSeries(macdMain_M5,   true);
   ArraySetAsSeries(macdSignal_M5, true);
   ArraySetAsSeries(macdHist_M5,   true);
   ArraySetAsSeries(macdMain_H1,   true);
   ArraySetAsSeries(macdSignal_H1, true);
   ArraySetAsSeries(macdHist_H1,   true);

   if(CopyBuffer(handleMACD_M5, 0, 0, 4, macdMain_M5)   < 4) return;
   if(CopyBuffer(handleMACD_M5, 1, 0, 4, macdSignal_M5) < 4) return;
   if(CopyBuffer(handleMACD_M5, 2, 0, 4, macdHist_M5)   < 4) return;
   if(CopyBuffer(handleMACD_H1, 0, 0, 2, macdMain_H1)   < 2) return;
   if(CopyBuffer(handleMACD_H1, 1, 0, 2, macdSignal_H1) < 2) return;
   if(CopyBuffer(handleMACD_H1, 2, 0, 2, macdHist_H1)   < 2) return;

   int macdScore = 0;
   // MACD crossover on M5 (15 pts)
   bool macdBullCross = (macdMain_M5[1] <= macdSignal_M5[1] && macdMain_M5[0] > macdSignal_M5[0]);
   // Histogram turning positive (10 pts)
   bool macdHistBull  = (macdHist_M5[1] < 0 && macdHist_M5[0] >= 0);
   // H1 MACD alignment
   bool macdH1Bull    = (macdMain_H1[0] > macdSignal_H1[0] || macdHist_H1[0] > 0);

   if(macdBullCross)         macdScore += 15;
   else if(macdHistBull)     macdScore += 10;
   if(macdH1Bull && macdScore > 0) macdScore += 10;
   buyScore += MathMin(macdScore, 25);

   macdScore = 0;
   bool macdBearCross = (macdMain_M5[1] >= macdSignal_M5[1] && macdMain_M5[0] < macdSignal_M5[0]);
   bool macdHistBear  = (macdHist_M5[1] > 0 && macdHist_M5[0] <= 0);
   bool macdH1Bear    = (macdMain_H1[0] < macdSignal_H1[0] || macdHist_H1[0] < 0);

   if(macdBearCross)         macdScore += 15;
   else if(macdHistBear)     macdScore += 10;
   if(macdH1Bear && macdScore > 0) macdScore += 10;
   sellScore += MathMin(macdScore, 25);

   // Clamp to 100
   buyScore  = MathMin(buyScore,  100);
   sellScore = MathMin(sellScore, 100);
}

//+------------------------------------------------------------------+
//| EXECUTE TRADE                                                    |
//+------------------------------------------------------------------+
void ExecuteTrade(ENUM_ORDER_TYPE orderType, int score)
{
   // Compute lot size using ATR-based position sizing
   double lotSize = ComputeLotSize();
   if(lotSize <= 0) return;

   double price  = (orderType == ORDER_TYPE_BUY) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                                                  : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double sl     = ComputeStopLoss(orderType, price);
   double tp     = ComputeTakeProfit(orderType, price);

   if(sl <= 0 || tp <= 0)
   {
      Print("Invalid SL/TP computed — skipping trade.");
      return;
   }

   string comment = StringFormat("BPE|Score:%d|WR:%.0f%%", score, winRate * 100);
   bool result    = (orderType == ORDER_TYPE_BUY)
                  ? trade.Buy(lotSize, _Symbol, price, sl, tp, comment)
                  : trade.Sell(lotSize, _Symbol, price, sl, tp, comment);

   if(result)
      Print("Trade opened: ", EnumToString(orderType), " Lots=", lotSize,
            " SL=", sl, " TP=", tp, " Score=", score);
   else
      Print("Trade failed: ", trade.ResultRetcodeDescription());
}

//+------------------------------------------------------------------+
//| POSITION SIZE (ATR-based + Dynamic Risk)                         |
//+------------------------------------------------------------------+
double ComputeLotSize()
{
   double atr[];
   ArraySetAsSeries(atr, true);
   if(CopyBuffer(handleATR_M5, 0, 0, 2, atr) < 2)
   {
      Print("ATR read error");
      return 0;
   }

   double atrValue  = atr[0];
   if(atrValue <= 0) return 0;

   // Dynamic risk: adapt between 0.5% and 3.0% based on win rate
   double minRisk = 0.5;
   double maxRisk = 3.0;
   dynamicRiskPct = minRisk + (maxRisk - minRisk) * winRate;
   dynamicRiskPct = MathMin(dynamicRiskPct, InpRiskPercent * 1.5); // Cap at 1.5x base
   dynamicRiskPct = MathMax(dynamicRiskPct, InpRiskPercent * 0.5); // Floor at 0.5x base

   double balance   = AccountInfoDouble(ACCOUNT_BALANCE);
   double riskAmt   = balance * dynamicRiskPct / 100.0;
   double slPips    = (atrValue * 1.5) / pipValue; // SL = 1.5× ATR
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);

   if(slPips <= 0 || tickValue <= 0 || tickSize <= 0) return 0;

   double lotSize = riskAmt / (slPips * pipValue / tickSize * tickValue);

   double lotMin  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double lotMax  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);

   lotSize = MathFloor(lotSize / lotStep) * lotStep;
   lotSize = MathMax(lotSize, lotMin);
   lotSize = MathMin(lotSize, lotMax);

   return lotSize;
}

//+------------------------------------------------------------------+
//| STOP LOSS & TAKE PROFIT                                          |
//+------------------------------------------------------------------+
double ComputeStopLoss(ENUM_ORDER_TYPE orderType, double price)
{
   double atr[];
   ArraySetAsSeries(atr, true);
   if(CopyBuffer(handleATR_M5, 0, 0, 2, atr) < 2) return 0;

   double slDistance = atr[0] * 1.5;
   double sl = (orderType == ORDER_TYPE_BUY) ? price - slDistance : price + slDistance;
   return NormalizeDouble(sl, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS));
}

double ComputeTakeProfit(ENUM_ORDER_TYPE orderType, double price)
{
   double atr[];
   ArraySetAsSeries(atr, true);
   if(CopyBuffer(handleATR_M5, 0, 0, 2, atr) < 2) return 0;

   double tpDistance = atr[0] * 3.0; // 2:1 RR minimum
   double tp = (orderType == ORDER_TYPE_BUY) ? price + tpDistance : price - tpDistance;
   return NormalizeDouble(tp, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS));
}

//+------------------------------------------------------------------+
//| MANAGE OPEN POSITIONS                                            |
//| Breakeven, Partial Close, Trailing Stop, Reverse Cross Exit      |
//+------------------------------------------------------------------+
void ManageOpenPositions()
{
   // Read MA crossover state for reverse exit check
   double maFast_M5[], maSlow_M5[];
   ArraySetAsSeries(maFast_M5, true);
   ArraySetAsSeries(maSlow_M5, true);
   bool maDataOk = (CopyBuffer(handleMA_Fast_M5, 0, 0, 3, maFast_M5) >= 3 &&
                    CopyBuffer(handleMA_Slow_M5, 0, 0, 3, maSlow_M5) >= 3);
   bool reverseBull = maDataOk && (maFast_M5[1] <= maSlow_M5[1] && maFast_M5[0] > maSlow_M5[0]);
   bool reverseBear = maDataOk && (maFast_M5[1] >= maSlow_M5[1] && maFast_M5[0] < maSlow_M5[0]);

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Magic() != InpMagicNumber) continue;
      if(posInfo.Symbol() != _Symbol) continue;

      ulong  ticket    = posInfo.Ticket();
      double openPrice = posInfo.PriceOpen();
      double curSL     = posInfo.StopLoss();
      double curTP     = posInfo.TakeProfit();
      double curPrice  = (posInfo.PositionType() == POSITION_TYPE_BUY)
                        ? SymbolInfoDouble(_Symbol, SYMBOL_BID)
                        : SymbolInfoDouble(_Symbol, SYMBOL_ASK);
      double volume    = posInfo.Volume();

      double profitPips = (posInfo.PositionType() == POSITION_TYPE_BUY)
                        ? (curPrice - openPrice) / pipValue
                        : (openPrice - curPrice) / pipValue;

      // --- 1. Reverse Crossover Exit ---
      if(posInfo.PositionType() == POSITION_TYPE_BUY && reverseBear)
      {
         trade.PositionClose(ticket);
         Print("Reverse bear cross — closed BUY #", ticket);
         UpdatePerformance(posInfo.Profit() > 0);
         continue;
      }
      if(posInfo.PositionType() == POSITION_TYPE_SELL && reverseBull)
      {
         trade.PositionClose(ticket);
         Print("Reverse bull cross — closed SELL #", ticket);
         UpdatePerformance(posInfo.Profit() > 0);
         continue;
      }

      // --- 2. Breakeven ---
      if(profitPips >= InpBreakevenPips)
      {
         double beSL = (posInfo.PositionType() == POSITION_TYPE_BUY)
                      ? NormalizeDouble(openPrice + pipValue, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS))
                      : NormalizeDouble(openPrice - pipValue, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS));

         bool needsUpdate = (posInfo.PositionType() == POSITION_TYPE_BUY && curSL < beSL) ||
                            (posInfo.PositionType() == POSITION_TYPE_SELL && (curSL > beSL || curSL == 0));
         if(needsUpdate)
         {
            trade.PositionModify(ticket, beSL, curTP);
            Print("Breakeven set for #", ticket, " SL=", beSL);
         }
      }

      // --- 3. Partial Close at 40 pips ---
      // We track partial closes by checking if volume has already been halved
      // (simplified: only close if volume > min lot * 2)
      double lotMin = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
      if(profitPips >= InpPartialClosePips && volume > lotMin * 1.5)
      {
         double closeVol = NormalizeDouble(volume * InpPartialClosePct / 100.0,
                                          (int)MathRound(-MathLog10(lotMin)));
         double lotStep  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
         closeVol = MathFloor(closeVol / lotStep) * lotStep;
         closeVol = MathMax(closeVol, lotMin);

         if(closeVol < volume)
         {
            trade.PositionClosePartial(ticket, closeVol);
            Print("Partial close ", InpPartialClosePct, "% for #", ticket);
         }
      }

      // --- 4. Advanced Trailing Stop (after partial close zone) ---
      if(profitPips >= InpPartialClosePips)
      {
         double trailDist = InpTrailingPips * pipValue;
         double stepDist  = InpTrailingStep * pipValue;

         if(posInfo.PositionType() == POSITION_TYPE_BUY)
         {
            double newSL = NormalizeDouble(curPrice - trailDist, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS));
            if(newSL > curSL + stepDist)
            {
               trade.PositionModify(ticket, newSL, curTP);
            }
         }
         else
         {
            double newSL = NormalizeDouble(curPrice + trailDist, (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS));
            if(newSL < curSL - stepDist || curSL == 0)
            {
               trade.PositionModify(ticket, newSL, curTP);
            }
         }
      }
   }
}

//+------------------------------------------------------------------+
//| DAILY RESET                                                      |
//+------------------------------------------------------------------+
void CheckDailyReset()
{
   MqlDateTime timeStruct;
   TimeToStruct(TimeCurrent(), timeStruct);
   timeStruct.hour   = 0;
   timeStruct.min    = 0;
   timeStruct.sec    = 0;
   datetime todayMidnight = StructToTime(timeStruct);

   if(todayMidnight != dailyResetTime)
      DailyReset();
}

void DailyReset()
{
   MqlDateTime timeStruct;
   TimeToStruct(TimeCurrent(), timeStruct);
   timeStruct.hour   = 0;
   timeStruct.min    = 0;
   timeStruct.sec    = 0;
   dailyResetTime    = StructToTime(timeStruct);
   dailyStartBalance = AccountInfoDouble(ACCOUNT_BALANCE);
   Print("Daily reset: balance=", dailyStartBalance, " at ", TimeToString(dailyResetTime));
}

//+------------------------------------------------------------------+
//| DAILY DRAWDOWN GUARD                                             |
//+------------------------------------------------------------------+
bool IsDailyDrawdownBreached()
{
   double currentEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   double drawdown      = (dailyStartBalance - currentEquity) / dailyStartBalance * 100.0;
   if(drawdown >= InpMaxDailyDrawdown)
   {
      static datetime lastWarn = 0;
      if(TimeCurrent() - lastWarn > 300)
      {
         Print("Daily drawdown limit reached: ", DoubleToString(drawdown, 2), "%");
         lastWarn = TimeCurrent();
      }
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| PORTFOLIO RISK                                                   |
//+------------------------------------------------------------------+
double GetPortfolioRiskPercent()
{
   double balance  = AccountInfoDouble(ACCOUNT_BALANCE);
   double openRisk = 0;

   for(int i = 0; i < PositionsTotal(); i++)
   {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Magic() != InpMagicNumber) continue;
      double posSL = posInfo.StopLoss();
      if(posSL <= 0) continue;

      double openPrice  = posInfo.PriceOpen();
      double volume     = posInfo.Volume();
      double slDist     = MathAbs(openPrice - posSL);
      double tickValue  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
      double tickSize   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
      double posRisk    = (slDist / tickSize) * tickValue * volume;
      openRisk         += posRisk;
   }
   return (balance > 0) ? openRisk / balance * 100.0 : 0;
}

//+------------------------------------------------------------------+
//| COUNT OPEN POSITIONS BY MAGIC                                    |
//+------------------------------------------------------------------+
int CountMagicPositions()
{
   int count = 0;
   for(int i = 0; i < PositionsTotal(); i++)
   {
      if(posInfo.SelectByIndex(i) &&
         posInfo.Magic() == InpMagicNumber &&
         posInfo.Symbol() == _Symbol)
         count++;
   }
   return count;
}

//+------------------------------------------------------------------+
//| TRADING SESSION CHECK                                            |
//+------------------------------------------------------------------+
bool IsInTradingSession()
{
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   int nowMins   = t.hour * 60 + t.min;
   int startMins = sessionStartHour * 60 + sessionStartMin;
   int endMins   = sessionEndHour   * 60 + sessionEndMin;
   return (nowMins >= startMins && nowMins < endMins);
}

//+------------------------------------------------------------------+
//| PARSE SESSION TIME (HH:MM)                                       |
//+------------------------------------------------------------------+
bool ParseSessionTime(string timeStr, int &hour, int &minute)
{
   string parts[];
   if(StringSplit(timeStr, ':', parts) != 2) return false;
   hour   = (int)StringToInteger(parts[0]);
   minute = (int)StringToInteger(parts[1]);
   if(hour < 0 || hour > 23 || minute < 0 || minute > 59) return false;
   return true;
}

//+------------------------------------------------------------------+
//| PERFORMANCE TRACKING (WIN RATE → DYNAMIC RISK)                   |
//+------------------------------------------------------------------+
void UpdatePerformance(bool isWin)
{
   totalTrades++;
   if(isWin) winTrades++;
   // Exponential moving average of win rate for smooth adaptation
   double instantWR = isWin ? 1.0 : 0.0;
   winRate = winRate * 0.9 + instantWR * 0.1;
   winRate = MathMax(0.2, MathMin(0.8, winRate)); // Clamp 20%-80%
}

//+------------------------------------------------------------------+
//| TRADE TRANSACTION EVENT (track closed trades)                    |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest     &request,
                        const MqlTradeResult      &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      HistoryDealSelect(trans.deal);
      long magic = HistoryDealGetInteger(trans.deal, DEAL_MAGIC);
      if(magic != InpMagicNumber) return;

      ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY)
      {
         double profit = HistoryDealGetDouble(trans.deal, DEAL_PROFIT);
         UpdatePerformance(profit > 0);
         Print("Deal closed. Profit=", profit,
               " WinRate=", DoubleToString(winRate * 100, 1), "%",
               " DynRisk=", DoubleToString(dynamicRiskPct, 2), "%");
      }
   }
}

//+------------------------------------------------------------------+
//| RELEASE INDICATOR HANDLE                                         |
//+------------------------------------------------------------------+
void ReleaseHandle(int &handle)
{
   if(handle != INVALID_HANDLE)
   {
      IndicatorRelease(handle);
      handle = INVALID_HANDLE;
   }
}
//+------------------------------------------------------------------+
