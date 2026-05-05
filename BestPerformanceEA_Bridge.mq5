//+------------------------------------------------------------------+
//|                                    BestPerformanceEA_Bridge.mq5  |
//|        Full Bridge EA — MT5 trades + HTTP sync with Web Panel    |
//|  EA pushes live data, polls signals, executes web panel orders   |
//+------------------------------------------------------------------+
#property copyright   "Best Performance EA Bridge"
#property link        ""
#property version     "2.00"
#property strict

#include <Trade\Trade.mqh>
#include <Trade\PositionInfo.mqh>
#include <Trade\SymbolInfo.mqh>

//+------------------------------------------------------------------+
//| INPUTS                                                           |
//+------------------------------------------------------------------+

input group "=== BRIDGE SERVER ==="
input string  InpServerURL        = "https://YOUR_REPLIT_APP.replit.app"; // Web Panel URL (no trailing slash)
input string  InpApiKey           = "";                                    // API Key (optional auth)
input int     InpPushIntervalSec  = 5;                                     // Data push interval (seconds)
input int     InpPollIntervalSec  = 2;                                     // Signal poll interval (seconds)

input group "=== IDENTITY ==="
input long    InpMagicNumber      = 202501;
input string  InpSymbol           = "";                  // Symbol (blank = current chart)

input group "=== MOVING AVERAGE ==="
input int     InpMAFastPeriod     = 10;
input int     InpMASlowPeriod     = 50;
input ENUM_MA_METHOD InpMAMethod  = MODE_EMA;
input ENUM_APPLIED_PRICE InpMAPrice = PRICE_CLOSE;

input group "=== RSI ==="
input int     InpRSIPeriod        = 14;
input double  InpRSIOversold      = 30.0;
input double  InpRSIOverbought    = 70.0;

input group "=== BOLLINGER BANDS ==="
input int     InpBBPeriod         = 20;
input double  InpBBDeviation      = 2.0;

input group "=== MACD ==="
input int     InpMACDFast         = 12;
input int     InpMACDSlow         = 26;
input int     InpMACDSignal       = 9;

input group "=== RISK MANAGEMENT ==="
input double  InpRiskPercent      = 1.0;
input double  InpMaxDailyDrawdown = 5.0;
input int     InpMaxPositions     = 5;
input double  InpPortfolioRiskMax = 10.0;
input int     InpATRPeriod        = 14;

input group "=== POSITION MANAGEMENT ==="
input int     InpBreakevenPips    = 25;
input int     InpPartialClosePips = 40;
input double  InpPartialClosePct  = 50.0;
input int     InpTrailingPips     = 30;
input int     InpTrailingStep     = 10;

input group "=== SIGNAL QUALITY ==="
input int     InpMinScore         = 60;

input group "=== TRADING SESSION ==="
input string  InpSessionStart     = "08:00";
input string  InpSessionEnd       = "20:00";

//+------------------------------------------------------------------+
//| GLOBALS                                                          |
//+------------------------------------------------------------------+

CTrade        trade;
CPositionInfo posInfo;
CSymbolInfo   symInfo;

string tradingSymbol = "";

int handleMA_Fast_M5 = INVALID_HANDLE;
int handleMA_Slow_M5 = INVALID_HANDLE;
int handleRSI_M5     = INVALID_HANDLE;
int handleBB_M5      = INVALID_HANDLE;
int handleMACD_M5    = INVALID_HANDLE;
int handleATR_M5     = INVALID_HANDLE;
int handleMA_Fast_H1 = INVALID_HANDLE;
int handleMA_Slow_H1 = INVALID_HANDLE;
int handleRSI_H1     = INVALID_HANDLE;
int handleMACD_H1    = INVALID_HANDLE;
int handleMA_Fast_H4 = INVALID_HANDLE;
int handleMA_Slow_H4 = INVALID_HANDLE;
int handleRSI_H4     = INVALID_HANDLE;

static datetime lastTickTime    = 0;
static datetime dailyResetTime  = 0;
static double   dailyStartBalance = 0;
static double   dynamicRiskPct  = 0;

static int      totalTrades     = 0;
static int      winTrades       = 0;
static double   winRate         = 0.5;

double pipValue   = 0.0;
double pointValue = 0.0;

int sessionStartHour = 8, sessionStartMin = 0;
int sessionEndHour   = 20, sessionEndMin  = 0;

static datetime lastPushTime    = 0;
static datetime lastPollTime    = 0;
static bool     eaRunning       = true;

//+------------------------------------------------------------------+
//| INIT                                                             |
//+------------------------------------------------------------------+
int OnInit()
{
   tradingSymbol = (InpSymbol == "") ? _Symbol : InpSymbol;

   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(10);
   trade.SetTypeFilling(ORDER_FILLING_FOK);

   symInfo.Name(tradingSymbol);
   symInfo.Refresh();

   int digits    = (int)SymbolInfoInteger(tradingSymbol, SYMBOL_DIGITS);
   pointValue    = SymbolInfoDouble(tradingSymbol, SYMBOL_POINT);
   pipValue      = (digits == 3 || digits == 5) ? pointValue * 10.0 : pointValue;

   if(!ParseSessionTime(InpSessionStart, sessionStartHour, sessionStartMin) ||
      !ParseSessionTime(InpSessionEnd,   sessionEndHour,   sessionEndMin))
   {
      Print("ERROR: Invalid session time format.");
      return INIT_FAILED;
   }

   handleMA_Fast_M5 = iMA(tradingSymbol, PERIOD_M5, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_M5 = iMA(tradingSymbol, PERIOD_M5, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_M5     = iRSI(tradingSymbol, PERIOD_M5, InpRSIPeriod, InpMAPrice);
   handleBB_M5      = iBands(tradingSymbol, PERIOD_M5, InpBBPeriod, 0, InpBBDeviation, InpMAPrice);
   handleMACD_M5    = iMACD(tradingSymbol, PERIOD_M5, InpMACDFast, InpMACDSlow, InpMACDSignal, InpMAPrice);
   handleATR_M5     = iATR(tradingSymbol, PERIOD_M5, InpATRPeriod);
   handleMA_Fast_H1 = iMA(tradingSymbol, PERIOD_H1, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_H1 = iMA(tradingSymbol, PERIOD_H1, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_H1     = iRSI(tradingSymbol, PERIOD_H1, InpRSIPeriod, InpMAPrice);
   handleMACD_H1    = iMACD(tradingSymbol, PERIOD_H1, InpMACDFast, InpMACDSlow, InpMACDSignal, InpMAPrice);
   handleMA_Fast_H4 = iMA(tradingSymbol, PERIOD_H4, InpMAFastPeriod, 0, InpMAMethod, InpMAPrice);
   handleMA_Slow_H4 = iMA(tradingSymbol, PERIOD_H4, InpMASlowPeriod, 0, InpMAMethod, InpMAPrice);
   handleRSI_H4     = iRSI(tradingSymbol, PERIOD_H4, InpRSIPeriod, InpMAPrice);

   if(handleMA_Fast_M5 == INVALID_HANDLE || handleMA_Slow_M5 == INVALID_HANDLE ||
      handleRSI_M5 == INVALID_HANDLE || handleBB_M5 == INVALID_HANDLE ||
      handleMACD_M5 == INVALID_HANDLE || handleATR_M5 == INVALID_HANDLE)
   {
      Print("ERROR: Failed to create indicator handles.");
      return INIT_FAILED;
   }

   DailyReset();
   Print("BPE Bridge v2.0 initialized | Symbol=", tradingSymbol,
         " | Server=", InpServerURL);
   return INIT_SUCCEEDED;
}

//+------------------------------------------------------------------+
//| DEINIT                                                           |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   ReleaseHandle(handleMA_Fast_M5); ReleaseHandle(handleMA_Slow_M5);
   ReleaseHandle(handleRSI_M5);     ReleaseHandle(handleBB_M5);
   ReleaseHandle(handleMACD_M5);    ReleaseHandle(handleATR_M5);
   ReleaseHandle(handleMA_Fast_H1); ReleaseHandle(handleMA_Slow_H1);
   ReleaseHandle(handleRSI_H1);     ReleaseHandle(handleMACD_H1);
   ReleaseHandle(handleMA_Fast_H4); ReleaseHandle(handleMA_Slow_H4);
   ReleaseHandle(handleRSI_H4);
   Print("BPE Bridge deinitialized.");
}

//+------------------------------------------------------------------+
//| ONTICK                                                           |
//+------------------------------------------------------------------+
void OnTick()
{
   MqlTick tick;
   if(!SymbolInfoTick(tradingSymbol, tick)) return;
   if(tick.time == lastTickTime) return;
   lastTickTime = tick.time;

   CheckDailyReset();
   if(IsDailyDrawdownBreached()) return;

   datetime now = TimeCurrent();

   // Push live data to server every N seconds
   if(now - lastPushTime >= InpPushIntervalSec)
   {
      PushDataToServer();
      lastPushTime = now;
   }

   // Poll server for pending signals every N seconds
   if(now - lastPollTime >= InpPollIntervalSec)
   {
      PollAndExecuteSignals();
      lastPollTime = now;
   }

   // Core EA logic (only runs if eaRunning)
   if(eaRunning)
   {
      ManageOpenPositions();

      if(IsInTradingSession() &&
         CountMagicPositions() < InpMaxPositions &&
         GetPortfolioRiskPercent() < InpPortfolioRiskMax)
      {
         int buyScore = 0, sellScore = 0;
         ComputeSignalScore(buyScore, sellScore);
         if(buyScore >= InpMinScore)
            ExecuteTrade(ORDER_TYPE_BUY, buyScore);
         else if(sellScore >= InpMinScore)
            ExecuteTrade(ORDER_TYPE_SELL, sellScore);
      }
   }
}

//+------------------------------------------------------------------+
//| HTTP PUSH — send live account data to web server                 |
//+------------------------------------------------------------------+
void PushDataToServer()
{
   string positionsJson = "[";
   bool first = true;
   for(int i = 0; i < PositionsTotal(); i++)
   {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Magic() != InpMagicNumber) continue;

      double openPx  = posInfo.PriceOpen();
      double curPx   = (posInfo.PositionType() == POSITION_TYPE_BUY)
                      ? SymbolInfoDouble(posInfo.Symbol(), SYMBOL_BID)
                      : SymbolInfoDouble(posInfo.Symbol(), SYMBOL_ASK);
      double pips    = (posInfo.PositionType() == POSITION_TYPE_BUY)
                      ? (curPx - openPx) / pipValue
                      : (openPx - curPx) / pipValue;

      if(!first) positionsJson += ",";
      first = false;
      positionsJson += StringFormat(
         "{\"ticket\":%d,\"symbol\":\"%s\",\"type\":\"%s\","
         "\"lots\":%.2f,\"openPrice\":%.5f,\"currentPrice\":%.5f,"
         "\"stopLoss\":%.5f,\"takeProfit\":%.5f,"
         "\"profit\":%.2f,\"profitPips\":%.1f,"
         "\"openTime\":\"%s\",\"comment\":\"%s\"}",
         (int)posInfo.Ticket(),
         posInfo.Symbol(),
         (posInfo.PositionType() == POSITION_TYPE_BUY) ? "BUY" : "SELL",
         posInfo.Volume(),
         openPx, curPx,
         posInfo.StopLoss(), posInfo.TakeProfit(),
         posInfo.Profit(), pips,
         TimeToString(posInfo.TimeOpen(), TIME_DATE | TIME_MINUTES),
         posInfo.Comment()
      );
   }
   positionsJson += "]";

   double balance     = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity      = AccountInfoDouble(ACCOUNT_EQUITY);
   double freeMargin  = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
   double marginLevel = AccountInfoDouble(ACCOUNT_MARGIN_LEVEL);
   double dailyPnl    = equity - dailyStartBalance;

   string body = StringFormat(
      "{\"apiKey\":\"%s\",\"magic\":%d,\"symbol\":\"%s\","
      "\"balance\":%.2f,\"equity\":%.2f,\"freeMargin\":%.2f,"
      "\"marginLevel\":%.2f,\"dailyPnl\":%.2f,"
      "\"totalTrades\":%d,\"winTrades\":%d,\"winRate\":%.4f,"
      "\"dynamicRisk\":%.4f,\"isRunning\":%s,"
      "\"positions\":%s,\"serverTime\":\"%s\"}",
      InpApiKey, (int)InpMagicNumber, tradingSymbol,
      balance, equity, freeMargin,
      marginLevel, dailyPnl,
      totalTrades, winTrades, winRate,
      dynamicRiskPct, eaRunning ? "true" : "false",
      positionsJson,
      TimeToString(TimeCurrent(), TIME_DATE | TIME_MINUTES | TIME_SECONDS)
   );

   HttpPost("/api/ea/data", body);
}

//+------------------------------------------------------------------+
//| HTTP POLL — fetch pending signals and execute them               |
//+------------------------------------------------------------------+
void PollAndExecuteSignals()
{
   string response = "";
   int statusCode  = HttpGet("/api/signals", response);
   if(statusCode != 200 || StringLen(response) < 5) return;

   // Simple JSON array parser — extract each signal object
   int pos = 0;
   while(true)
   {
      int start = StringFind(response, "{", pos);
      if(start < 0) break;

      int depth = 1;
      int end   = start + 1;
      while(end < StringLen(response) && depth > 0)
      {
         string ch = StringSubstr(response, end, 1);
         if(ch == "{") depth++;
         else if(ch == "}") depth--;
         end++;
      }
      if(depth != 0) break;

      string signalJson = StringSubstr(response, start, end - start);
      ProcessSignal(signalJson);
      pos = end;
   }
}

void ProcessSignal(string json)
{
   string id     = ExtractJsonString(json, "id");
   string type   = ExtractJsonString(json, "type");
   string status = ExtractJsonString(json, "status");

   if(id == "" || type == "" || status != "pending") return;

   Print("Processing signal: id=", id, " type=", type);

   bool ok = false;
   string failReason = "";

   if(type == "START")
   {
      eaRunning = true;
      ok = true;
      Print("EA STARTED via web panel");
   }
   else if(type == "STOP")
   {
      eaRunning = false;
      ok = true;
      Print("EA STOPPED via web panel");
   }
   else if(type == "CLOSE_ALL")
   {
      ok = CloseAllMagicPositions();
   }
   else if(type == "CLOSE_TICKET")
   {
      string ticketStr = ExtractJsonString(json, "ticket");
      ulong  ticket    = (ulong)StringToInteger(ticketStr);
      if(ticket > 0)
         ok = trade.PositionClose(ticket);
      else
         failReason = "invalid ticket";
   }
   else if(type == "BUY")
   {
      string sym    = ExtractJsonString(json, "symbol");
      double lots   = StringToDouble(ExtractJsonValue(json, "lots"));
      double sl     = StringToDouble(ExtractJsonValue(json, "stopLoss"));
      double tp     = StringToDouble(ExtractJsonValue(json, "takeProfit"));
      if(sym == "") sym = tradingSymbol;
      if(lots <= 0) lots = ComputeLotSize();
      double price  = SymbolInfoDouble(sym, SYMBOL_ASK);
      ok = trade.Buy(lots, sym, price, sl, tp, "WEB-BUY");
   }
   else if(type == "SELL")
   {
      string sym  = ExtractJsonString(json, "symbol");
      double lots = StringToDouble(ExtractJsonValue(json, "lots"));
      double sl   = StringToDouble(ExtractJsonValue(json, "stopLoss"));
      double tp   = StringToDouble(ExtractJsonValue(json, "takeProfit"));
      if(sym == "") sym = tradingSymbol;
      if(lots <= 0) lots = ComputeLotSize();
      double price = SymbolInfoDouble(sym, SYMBOL_BID);
      ok = trade.Sell(lots, sym, price, sl, tp, "WEB-SELL");
   }
   else if(type == "UPDATE_CONFIG")
   {
      // Config is already stored on server; EA reads it on next config poll
      ok = true;
   }

   // Acknowledge signal
   string ackStatus = ok ? "acknowledged" : "failed";
   string ackBody   = StringFormat("{\"status\":\"%s\",\"message\":\"%s\"}",
                                   ackStatus,
                                   ok ? "executed" : failReason);
   HttpPost("/api/signals/" + id + "/ack", ackBody);
}

bool CloseAllMagicPositions()
{
   bool allOk = true;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Magic() != InpMagicNumber) continue;
      if(!trade.PositionClose(posInfo.Ticket()))
         allOk = false;
   }
   return allOk;
}

//+------------------------------------------------------------------+
//| HTTP HELPERS                                                     |
//+------------------------------------------------------------------+
int HttpGet(string path, string &response)
{
   string url      = InpServerURL + path;
   string headers  = "Content-Type: application/json\r\nAccept: application/json\r\n";
   char   reqData[];
   char   resData[];
   string resHeaders;

   int code = WebRequest("GET", url, headers, 5000, reqData, resData, resHeaders);
   if(code > 0) response = CharArrayToString(resData);
   return code;
}

int HttpPost(string path, string body)
{
   string url     = InpServerURL + path;
   string headers = "Content-Type: application/json\r\nAccept: application/json\r\n";
   char   reqData[], resData[];
   string resHeaders;

   StringToCharArray(body, reqData, 0, StringLen(body));
   int code = WebRequest("POST", url, headers, 5000, reqData, resData, resHeaders);
   return code;
}

//+------------------------------------------------------------------+
//| SIMPLE JSON HELPERS                                              |
//+------------------------------------------------------------------+
string ExtractJsonString(string json, string key)
{
   string search = "\"" + key + "\":\"";
   int start = StringFind(json, search);
   if(start < 0) return "";
   start += StringLen(search);
   int end = StringFind(json, "\"", start);
   if(end < 0) return "";
   return StringSubstr(json, start, end - start);
}

string ExtractJsonValue(string json, string key)
{
   string search = "\"" + key + "\":";
   int start = StringFind(json, search);
   if(start < 0) return "";
   start += StringLen(search);
   while(start < StringLen(json) && StringSubstr(json, start, 1) == " ") start++;
   int end = start;
   while(end < StringLen(json))
   {
      string ch = StringSubstr(json, end, 1);
      if(ch == "," || ch == "}" || ch == "]") break;
      end++;
   }
   return StringSubstr(json, start, end - start);
}

//+------------------------------------------------------------------+
//| SIGNAL SCORING (same as v1)                                      |
//+------------------------------------------------------------------+
void ComputeSignalScore(int &buyScore, int &sellScore)
{
   buyScore = 0; sellScore = 0;

   double maFast_M5[], maSlow_M5[], maFast_H1[], maSlow_H1[], maFast_H4[], maSlow_H4[];
   ArraySetAsSeries(maFast_M5,true); ArraySetAsSeries(maSlow_M5,true);
   ArraySetAsSeries(maFast_H1,true); ArraySetAsSeries(maSlow_H1,true);
   ArraySetAsSeries(maFast_H4,true); ArraySetAsSeries(maSlow_H4,true);
   if(CopyBuffer(handleMA_Fast_M5,0,0,3,maFast_M5)<3) return;
   if(CopyBuffer(handleMA_Slow_M5,0,0,3,maSlow_M5)<3) return;
   if(CopyBuffer(handleMA_Fast_H1,0,0,2,maFast_H1)<2) return;
   if(CopyBuffer(handleMA_Slow_H1,0,0,2,maSlow_H1)<2) return;
   if(CopyBuffer(handleMA_Fast_H4,0,0,2,maFast_H4)<2) return;
   if(CopyBuffer(handleMA_Slow_H4,0,0,2,maSlow_H4)<2) return;

   bool maBullCross=(maFast_M5[1]<=maSlow_M5[1]&&maFast_M5[0]>maSlow_M5[0]);
   bool maBearCross=(maFast_M5[1]>=maSlow_M5[1]&&maFast_M5[0]<maSlow_M5[0]);
   bool maBullH1=(maFast_H1[0]>maSlow_H1[0]), maBearH1=(maFast_H1[0]<maSlow_H1[0]);
   bool maBullH4=(maFast_H4[0]>maSlow_H4[0]), maBearH4=(maFast_H4[0]<maSlow_H4[0]);
   int ms=0;
   if(maBullCross) ms=15; else if(maFast_M5[0]>maSlow_M5[0]) ms=10;
   if(maBullH1&&ms>0) ms+=5; if(maBullH4&&ms>0) ms+=5;
   buyScore+=MathMin(ms,25);
   ms=0;
   if(maBearCross) ms=15; else if(maFast_M5[0]<maSlow_M5[0]) ms=10;
   if(maBearH1&&ms>0) ms+=5; if(maBearH4&&ms>0) ms+=5;
   sellScore+=MathMin(ms,25);

   double rsi_M5[],rsi_H1[],rsi_H4[];
   ArraySetAsSeries(rsi_M5,true); ArraySetAsSeries(rsi_H1,true); ArraySetAsSeries(rsi_H4,true);
   if(CopyBuffer(handleRSI_M5,0,0,3,rsi_M5)<3) return;
   if(CopyBuffer(handleRSI_H1,0,0,2,rsi_H1)<2) return;
   if(CopyBuffer(handleRSI_H4,0,0,2,rsi_H4)<2) return;
   int rs=0;
   if(rsi_M5[2]<InpRSIOversold&&rsi_M5[1]<InpRSIOversold&&rsi_M5[0]>InpRSIOversold) rs=15;
   else if(rsi_M5[0]>50&&rsi_M5[0]>rsi_M5[1]&&rsi_H1[0]>50) rs=10;
   if(rsi_H1[0]>45&&rs>0) rs+=5; if(rsi_H4[0]>45&&rs>0) rs+=5;
   buyScore+=MathMin(rs,25);
   rs=0;
   if(rsi_M5[2]>InpRSIOverbought&&rsi_M5[1]>InpRSIOverbought&&rsi_M5[0]<InpRSIOverbought) rs=15;
   else if(rsi_M5[0]<50&&rsi_M5[0]<rsi_M5[1]&&rsi_H1[0]<50) rs=10;
   if(rsi_H1[0]<55&&rs>0) rs+=5; if(rsi_H4[0]<55&&rs>0) rs+=5;
   sellScore+=MathMin(rs,25);

   double bbU[],bbM[],bbL[],close[];
   ArraySetAsSeries(bbU,true); ArraySetAsSeries(bbM,true);
   ArraySetAsSeries(bbL,true); ArraySetAsSeries(close,true);
   if(CopyBuffer(handleBB_M5,1,0,3,bbU)<3) return;
   if(CopyBuffer(handleBB_M5,0,0,3,bbM)<3) return;
   if(CopyBuffer(handleBB_M5,2,0,3,bbL)<3) return;
   if(CopyClose(tradingSymbol,PERIOD_M5,0,3,close)<3) return;
   int bs=0;
   if(close[1]<=bbL[1]&&close[0]>bbL[0]) bs=20;
   else if(close[1]<bbU[1]&&close[0]>bbU[0]) bs=15;
   else if(close[1]<bbM[1]&&close[0]>bbM[0]) bs=10;
   buyScore+=MathMin(bs,25);
   bs=0;
   if(close[1]>=bbU[1]&&close[0]<bbU[0]) bs=20;
   else if(close[1]>bbL[1]&&close[0]<bbL[0]) bs=15;
   else if(close[1]>bbM[1]&&close[0]<bbM[0]) bs=10;
   sellScore+=MathMin(bs,25);

   double macdM[],macdS[],macdH[],macdH1M[],macdH1S[],macdH1H[];
   ArraySetAsSeries(macdM,true); ArraySetAsSeries(macdS,true); ArraySetAsSeries(macdH,true);
   ArraySetAsSeries(macdH1M,true); ArraySetAsSeries(macdH1S,true); ArraySetAsSeries(macdH1H,true);
   if(CopyBuffer(handleMACD_M5,0,0,4,macdM)<4) return;
   if(CopyBuffer(handleMACD_M5,1,0,4,macdS)<4) return;
   if(CopyBuffer(handleMACD_M5,2,0,4,macdH)<4) return;
   if(CopyBuffer(handleMACD_H1,0,0,2,macdH1M)<2) return;
   if(CopyBuffer(handleMACD_H1,1,0,2,macdH1S)<2) return;
   if(CopyBuffer(handleMACD_H1,2,0,2,macdH1H)<2) return;
   int mcd=0;
   if(macdM[1]<=macdS[1]&&macdM[0]>macdS[0]) mcd=15;
   else if(macdH[1]<0&&macdH[0]>=0) mcd=10;
   if((macdH1M[0]>macdH1S[0]||macdH1H[0]>0)&&mcd>0) mcd+=10;
   buyScore+=MathMin(mcd,25);
   mcd=0;
   if(macdM[1]>=macdS[1]&&macdM[0]<macdS[0]) mcd=15;
   else if(macdH[1]>0&&macdH[0]<=0) mcd=10;
   if((macdH1M[0]<macdH1S[0]||macdH1H[0]<0)&&mcd>0) mcd+=10;
   sellScore+=MathMin(mcd,25);

   buyScore=MathMin(buyScore,100);
   sellScore=MathMin(sellScore,100);
}

//+------------------------------------------------------------------+
//| EXECUTE TRADE                                                    |
//+------------------------------------------------------------------+
void ExecuteTrade(ENUM_ORDER_TYPE orderType, int score)
{
   double lotSize=ComputeLotSize();
   if(lotSize<=0) return;
   double price=(orderType==ORDER_TYPE_BUY)?SymbolInfoDouble(tradingSymbol,SYMBOL_ASK)
                                            :SymbolInfoDouble(tradingSymbol,SYMBOL_BID);
   double sl=ComputeStopLoss(orderType,price);
   double tp=ComputeTakeProfit(orderType,price);
   if(sl<=0||tp<=0) return;
   string comment=StringFormat("BPE|Score:%d|WR:%.0f%%",score,winRate*100);
   bool ok=(orderType==ORDER_TYPE_BUY)?trade.Buy(lotSize,tradingSymbol,price,sl,tp,comment)
                                      :trade.Sell(lotSize,tradingSymbol,price,sl,tp,comment);
   if(!ok) Print("Trade failed: ",trade.ResultRetcodeDescription());
}

double ComputeLotSize()
{
   double atr[]; ArraySetAsSeries(atr,true);
   if(CopyBuffer(handleATR_M5,0,0,2,atr)<2) return 0;
   double minRisk=0.5,maxRisk=3.0;
   dynamicRiskPct=minRisk+(maxRisk-minRisk)*winRate;
   dynamicRiskPct=MathMin(dynamicRiskPct,InpRiskPercent*1.5);
   dynamicRiskPct=MathMax(dynamicRiskPct,InpRiskPercent*0.5);
   double balance=AccountInfoDouble(ACCOUNT_BALANCE);
   double riskAmt=balance*dynamicRiskPct/100.0;
   double slPips=(atr[0]*1.5)/pipValue;
   double tickValue=SymbolInfoDouble(tradingSymbol,SYMBOL_TRADE_TICK_VALUE);
   double tickSize=SymbolInfoDouble(tradingSymbol,SYMBOL_TRADE_TICK_SIZE);
   if(slPips<=0||tickValue<=0||tickSize<=0) return 0;
   double lotSize=riskAmt/(slPips*pipValue/tickSize*tickValue);
   double lotMin=SymbolInfoDouble(tradingSymbol,SYMBOL_VOLUME_MIN);
   double lotMax=SymbolInfoDouble(tradingSymbol,SYMBOL_VOLUME_MAX);
   double lotStep=SymbolInfoDouble(tradingSymbol,SYMBOL_VOLUME_STEP);
   lotSize=MathFloor(lotSize/lotStep)*lotStep;
   return MathMax(lotMin,MathMin(lotMax,lotSize));
}

double ComputeStopLoss(ENUM_ORDER_TYPE ot, double price)
{
   double atr[]; ArraySetAsSeries(atr,true);
   if(CopyBuffer(handleATR_M5,0,0,2,atr)<2) return 0;
   double sl=(ot==ORDER_TYPE_BUY)?price-atr[0]*1.5:price+atr[0]*1.5;
   return NormalizeDouble(sl,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS));
}

double ComputeTakeProfit(ENUM_ORDER_TYPE ot, double price)
{
   double atr[]; ArraySetAsSeries(atr,true);
   if(CopyBuffer(handleATR_M5,0,0,2,atr)<2) return 0;
   double tp=(ot==ORDER_TYPE_BUY)?price+atr[0]*3.0:price-atr[0]*3.0;
   return NormalizeDouble(tp,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS));
}

//+------------------------------------------------------------------+
//| MANAGE POSITIONS                                                 |
//+------------------------------------------------------------------+
void ManageOpenPositions()
{
   double maFast_M5[],maSlow_M5[];
   ArraySetAsSeries(maFast_M5,true); ArraySetAsSeries(maSlow_M5,true);
   bool maOk=(CopyBuffer(handleMA_Fast_M5,0,0,3,maFast_M5)>=3&&
              CopyBuffer(handleMA_Slow_M5,0,0,3,maSlow_M5)>=3);
   bool revBull=maOk&&(maFast_M5[1]<=maSlow_M5[1]&&maFast_M5[0]>maSlow_M5[0]);
   bool revBear=maOk&&(maFast_M5[1]>=maSlow_M5[1]&&maFast_M5[0]<maSlow_M5[0]);

   for(int i=PositionsTotal()-1;i>=0;i--)
   {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Magic()!=InpMagicNumber||posInfo.Symbol()!=tradingSymbol) continue;
      ulong  ticket=posInfo.Ticket();
      double openPx=posInfo.PriceOpen(), curSL=posInfo.StopLoss(), curTP=posInfo.TakeProfit();
      double curPx=(posInfo.PositionType()==POSITION_TYPE_BUY)?SymbolInfoDouble(tradingSymbol,SYMBOL_BID)
                                                               :SymbolInfoDouble(tradingSymbol,SYMBOL_ASK);
      double profit=(posInfo.PositionType()==POSITION_TYPE_BUY)?(curPx-openPx)/pipValue:(openPx-curPx)/pipValue;
      double volume=posInfo.Volume();

      if(posInfo.PositionType()==POSITION_TYPE_BUY&&revBear){trade.PositionClose(ticket);UpdatePerformance(posInfo.Profit()>0);continue;}
      if(posInfo.PositionType()==POSITION_TYPE_SELL&&revBull){trade.PositionClose(ticket);UpdatePerformance(posInfo.Profit()>0);continue;}

      if(profit>=InpBreakevenPips)
      {
         double beSL=(posInfo.PositionType()==POSITION_TYPE_BUY)?NormalizeDouble(openPx+pipValue,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS))
                                                                  :NormalizeDouble(openPx-pipValue,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS));
         bool needBE=(posInfo.PositionType()==POSITION_TYPE_BUY&&curSL<beSL)||(posInfo.PositionType()==POSITION_TYPE_SELL&&(curSL>beSL||curSL==0));
         if(needBE) trade.PositionModify(ticket,beSL,curTP);
      }

      double lotMin=SymbolInfoDouble(tradingSymbol,SYMBOL_VOLUME_MIN);
      if(profit>=InpPartialClosePips&&volume>lotMin*1.5)
      {
         double lotStep=SymbolInfoDouble(tradingSymbol,SYMBOL_VOLUME_STEP);
         double closeVol=MathFloor(volume*InpPartialClosePct/100.0/lotStep)*lotStep;
         closeVol=MathMax(closeVol,lotMin);
         if(closeVol<volume) trade.PositionClosePartial(ticket,closeVol);
      }

      if(profit>=InpPartialClosePips)
      {
         double tDist=InpTrailingPips*pipValue, sDist=InpTrailingStep*pipValue;
         if(posInfo.PositionType()==POSITION_TYPE_BUY){double ns=NormalizeDouble(curPx-tDist,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS));if(ns>curSL+sDist)trade.PositionModify(ticket,ns,curTP);}
         else{double ns=NormalizeDouble(curPx+tDist,(int)SymbolInfoInteger(tradingSymbol,SYMBOL_DIGITS));if(ns<curSL-sDist||curSL==0)trade.PositionModify(ticket,ns,curTP);}
      }
   }
}

//+------------------------------------------------------------------+
//| DAILY / DRAWDOWN / SESSION / PERFORMANCE                        |
//+------------------------------------------------------------------+
void CheckDailyReset(){MqlDateTime t;TimeToStruct(TimeCurrent(),t);t.hour=0;t.min=0;t.sec=0;if(StructToTime(t)!=dailyResetTime)DailyReset();}
void DailyReset(){MqlDateTime t;TimeToStruct(TimeCurrent(),t);t.hour=0;t.min=0;t.sec=0;dailyResetTime=StructToTime(t);dailyStartBalance=AccountInfoDouble(ACCOUNT_BALANCE);}
bool IsDailyDrawdownBreached(){double dd=(dailyStartBalance-AccountInfoDouble(ACCOUNT_EQUITY))/dailyStartBalance*100.0;return dd>=InpMaxDailyDrawdown;}
bool IsInTradingSession(){MqlDateTime t;TimeToStruct(TimeCurrent(),t);int n=t.hour*60+t.min;return n>=(sessionStartHour*60+sessionStartMin)&&n<(sessionEndHour*60+sessionEndMin);}
bool ParseSessionTime(string s,int &h,int &m){string p[];if(StringSplit(s,':',p)!=2)return false;h=(int)StringToInteger(p[0]);m=(int)StringToInteger(p[1]);return h>=0&&h<=23&&m>=0&&m<=59;}
void UpdatePerformance(bool win){totalTrades++;if(win)winTrades++;winRate=winRate*0.9+(win?1.0:0.0)*0.1;winRate=MathMax(0.2,MathMin(0.8,winRate));}
int CountMagicPositions(){int c=0;for(int i=0;i<PositionsTotal();i++){if(posInfo.SelectByIndex(i)&&posInfo.Magic()==InpMagicNumber&&posInfo.Symbol()==tradingSymbol)c++;}return c;}
double GetPortfolioRiskPercent(){double b=AccountInfoDouble(ACCOUNT_BALANCE),r=0;for(int i=0;i<PositionsTotal();i++){if(!posInfo.SelectByIndex(i)||posInfo.Magic()!=InpMagicNumber)continue;double sl=posInfo.StopLoss();if(sl<=0)continue;double dist=MathAbs(posInfo.PriceOpen()-sl),tv=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_VALUE),ts=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE);r+=(dist/ts)*tv*posInfo.Volume();}return b>0?r/b*100.0:0;}
void ReleaseHandle(int &h){if(h!=INVALID_HANDLE){IndicatorRelease(h);h=INVALID_HANDLE;}}

void OnTradeTransaction(const MqlTradeTransaction &trans,const MqlTradeRequest &req,const MqlTradeResult &res)
{
   if(trans.type==TRADE_TRANSACTION_DEAL_ADD){HistoryDealSelect(trans.deal);if(HistoryDealGetInteger(trans.deal,DEAL_MAGIC)!=InpMagicNumber)return;ENUM_DEAL_ENTRY e=(ENUM_DEAL_ENTRY)HistoryDealGetInteger(trans.deal,DEAL_ENTRY);if(e==DEAL_ENTRY_OUT||e==DEAL_ENTRY_OUT_BY){double p=HistoryDealGetDouble(trans.deal,DEAL_PROFIT);UpdatePerformance(p>0);}}
}
//+------------------------------------------------------------------+
